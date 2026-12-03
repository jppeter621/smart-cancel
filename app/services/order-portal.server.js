import db from "../db.server";

/**
 * Normalizes an order ID into a Shopify Order GID.
 */
export function toOrderGid(id) {
  const str = String(id || "").trim();
  if (!str) return "";
  if (str.startsWith("gid://shopify/Order/")) return str;
  return `gid://shopify/Order/${str}`;
}

/**
 * Normalizes a shop domain from either URL or hostname string.
 */
export function normalizeShopDomain(dest) {
  if (!dest) return "";
  try {
    if (dest.startsWith("http://") || dest.startsWith("https://")) {
      return new URL(dest).hostname;
    }
  } catch {
    // Fallback to plain string cleanup
  }
  return String(dest).replace(/^https?:\/\//, "").split("/")[0].trim();
}

/**
 * Fetches or initializes CancelSettings for a shop.
 */
export async function getOrCreateShopSettings(shop) {
  let settings = await db.cancelSettings.findUnique({ where: { shop } });
  if (!settings) {
    settings = await db.cancelSettings.create({
      data: {
        shop,
        cancellationWindowMinutes: 60,
        allowCancellation: true,
        allowAddressEdit: true,
        autoRestock: true,
        autoRefund: true,
      },
    });
  }
  return settings;
}

const ORDER_DETAILS_QUERY = `#graphql
  query getOrderDetails($id: ID!) {
    order(id: $id) {
      id
      name
      createdAt
      cancelledAt
      cancelReason
      displayFinancialStatus
      displayFulfillmentStatus
      customer {
        id
      }
      shippingAddress {
        address1
        address2
        city
        province
        provinceCode
        zip
        country
        countryCodeV2
        name
        firstName
        lastName
        phone
      }
    }
  }
`;

const CUSTOMER_ORDERS_QUERY = `#graphql
  query getCustomerRecentOrders($id: ID!) {
    customer(id: $id) {
      id
      orders(first: 5, sortKey: CREATED_AT, reverse: true) {
        nodes {
          id
          name
          createdAt
          cancelledAt
          cancelReason
          displayFinancialStatus
          displayFulfillmentStatus
          customer {
            id
          }
          shippingAddress {
            address1
            address2
            city
            province
            provinceCode
            zip
            country
            countryCodeV2
            name
            firstName
            lastName
            phone
          }
        }
      }
    }
  }
`;

/**
 * Computes self-service eligibility payload for a Shopify order object.
 */
export function buildOrderEligibility(order, settings) {
  const orderCreatedAt = new Date(order.createdAt).getTime();
  const now = Date.now();
  const minutesElapsed = Math.max(0, Math.floor((now - orderCreatedAt) / 60000));
  const windowMinutes = settings.cancellationWindowMinutes || 60;
  const remainingMinutes = Math.max(0, windowMinutes - minutesElapsed);
  const isWindowExpired = remainingMinutes <= 0;

  const isFulfilled =
    order.displayFulfillmentStatus === "FULFILLED" ||
    order.displayFulfillmentStatus === "IN_TRANSIT" ||
    order.displayFulfillmentStatus === "OUT_FOR_DELIVERY";

  const isAlreadyCancelled = Boolean(order.cancelledAt);

  let cancelDisabledReason = null;
  if (isAlreadyCancelled) {
    cancelDisabledReason = "This order has already been cancelled.";
  } else if (isFulfilled) {
    cancelDisabledReason =
      "This order has already been fulfilled and cannot be cancelled online.";
  } else if (isWindowExpired) {
    cancelDisabledReason = `The self-service cancellation window (${windowMinutes} minutes) has expired.`;
  } else if (!settings.allowCancellation) {
    cancelDisabledReason =
      "Self-service order cancellation is currently disabled by the store.";
  }

  let addressEditDisabledReason = null;
  if (isAlreadyCancelled) {
    addressEditDisabledReason = "Cannot edit address for a cancelled order.";
  } else if (isFulfilled) {
    addressEditDisabledReason = "This order has already been fulfilled.";
  } else if (isWindowExpired) {
    addressEditDisabledReason = `The address correction window (${windowMinutes} minutes) has expired.`;
  } else if (!settings.allowAddressEdit) {
    addressEditDisabledReason =
      "Address editing is currently disabled by the store.";
  }

  const reasonsList = (settings.reasonOptions || "")
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);

  return {
    orderId: order.id,
    orderName: order.name,
    createdAt: order.createdAt,
    eligibleForCancel: !cancelDisabledReason,
    cancelDisabledReason,
    eligibleForAddressEdit: !addressEditDisabledReason,
    addressEditDisabledReason,
    remainingMinutes,
    windowMinutes,
    isWindowExpired,
    isAlreadyCancelled,
    isFulfilled,
    reasons: reasonsList.length
      ? reasonsList
      : ["Ordered by mistake", "Changed my mind", "Wrong shipping address", "Other"],
    shippingAddress: order.shippingAddress,
    retentionOffer: settings.retentionDiscountEnabled
      ? {
          enabled: true,
          code: settings.retentionDiscountCode || "KEEP10",
          percent: settings.retentionDiscountPercent || 10,
        }
      : { enabled: false },
  };
}

/**
 * Fetches an order from Shopify Admin GraphQL and validates optional customer ownership.
 */
export async function fetchOrderForCustomer(admin, rawOrderId, expectedCustomerGid = null) {
  const orderGid = toOrderGid(rawOrderId);
  if (!orderGid) {
    return { error: "Missing orderId", status: 400 };
  }

  const orderResponse = await admin.graphql(ORDER_DETAILS_QUERY, {
    variables: { id: orderGid },
  });
  const orderData = await orderResponse.json();

  if (orderData?.errors?.length) {
    const errMsg = orderData.errors.map((e) => e.message).join("; ");
    console.error("[SmartCancel] GraphQL getOrderDetails error:", errMsg);
    return { error: `Unable to load order: ${errMsg}`, status: 403 };
  }

  const order = orderData?.data?.order;
  if (!order) {
    return { error: "Order not found", status: 404 };
  }

  if (
    expectedCustomerGid &&
    order.customer?.id &&
    order.customer.id !== expectedCustomerGid
  ) {
    return { error: "Forbidden: Order does not belong to customer", status: 403 };
  }

  return { order, orderGid };
}

/**
 * Fetches recent orders and eligibility summaries for a logged-in customer.
 */
export async function fetchCustomerRecentOrders(admin, settings, customerGid) {
  const response = await admin.graphql(CUSTOMER_ORDERS_QUERY, {
    variables: { id: customerGid },
  });
  const payload = await response.json();

  if (payload?.errors?.length) {
    const errMsg = payload.errors.map((e) => e.message).join("; ");
    console.error("[SmartCancel] GraphQL getCustomerRecentOrders error:", errMsg);
    return { error: `Unable to load customer orders: ${errMsg}`, status: 403 };
  }

  const nodes = payload?.data?.customer?.orders?.nodes || [];
  return {
    orders: nodes.map((order) => buildOrderEligibility(order, settings)),
  };
}

/**
 * Cancels an eligible order via Shopify Admin GraphQL API and logs the audit record.
 */
export async function cancelOrderAction(
  admin,
  shop,
  settings,
  { orderId, orderName, customerEmail, reason, expectedCustomerGid = null }
) {
  const fetched = await fetchOrderForCustomer(admin, orderId, expectedCustomerGid);
  if (fetched.error) {
    return { success: false, error: fetched.error, status: fetched.status };
  }

  const eligibility = buildOrderEligibility(fetched.order, settings);
  if (!eligibility.eligibleForCancel) {
    return {
      success: false,
      error: eligibility.cancelDisabledReason || "Order is not eligible for cancellation.",
      status: 400,
    };
  }

  if (
    settings.plan === "FREE" &&
    settings.monthlyActionsCount >= settings.monthlyActionsLimit
  ) {
    return {
      success: false,
      error: "Monthly free action quota reached for store. Please contact support.",
      status: 429,
    };
  }

  const cancelResponse = await admin.graphql(
    `#graphql
    mutation cancelOrder($orderId: ID!, $reason: OrderCancelReason!, $refund: Boolean!, $restock: Boolean!) {
      orderCancel(orderId: $orderId, reason: $reason, refund: $refund, restock: $restock) {
        job {
          id
          done
        }
        orderCancelUserErrors {
          field
          message
        }
      }
    }`,
    {
      variables: {
        orderId: fetched.orderGid,
        reason: "CUSTOMER",
        refund: settings ? settings.autoRefund : true,
        restock: settings ? settings.autoRestock : true,
      },
    }
  );

  const cancelData = await cancelResponse.json();
  const cancelJob = cancelData?.data?.orderCancel?.job;
  const userErrors = cancelData?.data?.orderCancel?.orderCancelUserErrors || [];

  // Wait briefly for Shopify's async orderCancel job to complete so subsequent reloads see cancelledAt
  if (userErrors.length === 0 && cancelJob?.id && !cancelJob.done) {
    for (let attempt = 0; attempt < 6; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      try {
        const jobRes = await admin.graphql(
          `#graphql
          query checkCancelJob($id: ID!) {
            job(id: $id) {
              id
              done
            }
          }`,
          { variables: { id: cancelJob.id } }
        );
        const jobJson = await jobRes.json();
        if (jobJson?.data?.job?.done) break;
      } catch {
        break;
      }
    }
  }

  if (userErrors.length > 0) {
    const errMessage = userErrors.map((e) => e.message).join(", ");
    await db.cancelAction.create({
      data: {
        shop,
        orderId: fetched.orderGid,
        orderName: orderName || fetched.order.name || fetched.orderGid,
        customerEmail: customerEmail || null,
        actionType: "CANCEL",
        reason: reason || "Customer requested",
        status: "FAILED",
        errorMessage: errMessage,
      },
    });
    return { success: false, error: errMessage, status: 400 };
  }

  await db.cancelAction.create({
    data: {
      shop,
      orderId: fetched.orderGid,
      orderName: orderName || fetched.order.name || fetched.orderGid,
      customerEmail: customerEmail || null,
      actionType: "CANCEL",
      reason: reason || "Customer self-serve cancel",
      status: "SUCCESS",
    },
  });

  await db.cancelSettings.update({
    where: { shop },
    data: { monthlyActionsCount: { increment: 1 } },
  });

  return {
    success: true,
    message: "Order successfully cancelled and processed.",
    status: 200,
  };
}

/**
 * Parses a full name string into first and last name when separate fields are omitted.
 */
function splitFullName(fullName, fallbackFirst = "", fallbackLast = "") {
  const trimmed = (fullName || "").trim();
  if (!trimmed) {
    return { firstName: fallbackFirst, lastName: fallbackLast };
  }
  const parts = trimmed.split(/\s+/);
  return {
    firstName: parts[0] || fallbackFirst,
    lastName: parts.slice(1).join(" ") || fallbackLast,
  };
}

/**
 * Updates the shipping address on an eligible order via Shopify Admin GraphQL API.
 */
export async function updateAddressAction(
  admin,
  shop,
  settings,
  { orderId, orderName, customerEmail, shippingAddress, expectedCustomerGid = null }
) {
  if (!shippingAddress || !shippingAddress.address1 || !shippingAddress.city || !shippingAddress.zip) {
    return {
      success: false,
      error: "Street Address, City, and Postal/ZIP code are required.",
      status: 400,
    };
  }

  const fetched = await fetchOrderForCustomer(admin, orderId, expectedCustomerGid);
  if (fetched.error) {
    return { success: false, error: fetched.error, status: fetched.status };
  }

  const eligibility = buildOrderEligibility(fetched.order, settings);
  if (!eligibility.eligibleForAddressEdit) {
    return {
      success: false,
      error:
        eligibility.addressEditDisabledReason ||
        "Order is not eligible for address editing.",
      status: 400,
    };
  }

  const existing = fetched.order.shippingAddress || {};
  const parsedName = splitFullName(
    shippingAddress.name,
    shippingAddress.firstName || existing.firstName || "",
    shippingAddress.lastName || existing.lastName || ""
  );

  const updateResponse = await admin.graphql(
    `#graphql
    mutation updateOrderShippingAddress($input: OrderInput!) {
      orderUpdate(input: $input) {
        order {
          id
          shippingAddress {
            address1
            address2
            city
            province
            zip
            country
            name
          }
        }
        userErrors {
          field
          message
        }
      }
    }`,
    {
      variables: {
        input: {
          id: fetched.orderGid,
          shippingAddress: {
            address1: shippingAddress.address1,
            address2: shippingAddress.address2 ?? existing.address2 ?? "",
            city: shippingAddress.city,
            province: shippingAddress.province ?? existing.province ?? "",
            zip: shippingAddress.zip,
            country: shippingAddress.country || existing.country || "",
            firstName: parsedName.firstName,
            lastName: parsedName.lastName,
            phone: shippingAddress.phone ?? existing.phone ?? "",
          },
        },
      },
    }
  );

  const updateData = await updateResponse.json();
  const userErrors = updateData?.data?.orderUpdate?.userErrors || [];

  if (userErrors.length > 0) {
    const errMessage = userErrors.map((e) => e.message).join(", ");
    await db.cancelAction.create({
      data: {
        shop,
        orderId: fetched.orderGid,
        orderName: orderName || fetched.order.name || fetched.orderGid,
        customerEmail: customerEmail || null,
        actionType: "EDIT_ADDRESS",
        status: "FAILED",
        errorMessage: errMessage,
        details: JSON.stringify(shippingAddress),
      },
    });
    return { success: false, error: errMessage, status: 400 };
  }

  await db.cancelAction.create({
    data: {
      shop,
      orderId: fetched.orderGid,
      orderName: orderName || fetched.order.name || fetched.orderGid,
      customerEmail: customerEmail || null,
      actionType: "EDIT_ADDRESS",
      status: "SUCCESS",
      details: JSON.stringify(shippingAddress),
    },
  });

  return {
    success: true,
    message: "Shipping address updated successfully.",
    shippingAddress: updateData?.data?.orderUpdate?.order?.shippingAddress,
    status: 200,
  };
}
