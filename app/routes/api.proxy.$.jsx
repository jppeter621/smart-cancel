import { authenticate } from "../shopify.server";
import {
  buildOrderEligibility,
  cancelOrderAction,
  fetchCustomerRecentOrders,
  fetchOrderForCustomer,
  getOrCreateShopSettings,
  updateAddressAction,
} from "../services/order-portal.server";

function toCustomerGid(id) {
  if (!id) return null;
  const str = String(id).trim();
  if (!str) return null;
  if (str.startsWith("gid://shopify/Customer/")) return str;
  return `gid://shopify/Customer/${str}`;
}

export const loader = async ({ request }) => {
  const url = new URL(request.url);
  const path = url.pathname;

  const { admin, session } = await authenticate.public.appProxy(request);

  if (!session || !admin) {
    return Response.json(
      { error: "Unauthorized: App not installed or offline session missing" },
      { status: 401 }
    );
  }

  const shop = session.shop;
  const settings = await getOrCreateShopSettings(shop);
  const loggedInCustomerGid = toCustomerGid(
    url.searchParams.get("logged_in_customer_id")
  );

  // Endpoint: /api/proxy/eligibility
  if (path.endsWith("/eligibility")) {
    const rawOrderId = url.searchParams.get("order_id");
    if (!rawOrderId) {
      return Response.json(
        { error: "Missing order_id parameter" },
        { status: 400 }
      );
    }

    const fetched = await fetchOrderForCustomer(admin, rawOrderId);
    if (fetched.error) {
      return Response.json(
        { error: fetched.error },
        { status: fetched.status }
      );
    }

    return Response.json(buildOrderEligibility(fetched.order, settings));
  }

  // Endpoint: /api/proxy/customer-orders
  if (path.endsWith("/customer-orders")) {
    if (!loggedInCustomerGid) {
      return Response.json({ orders: [] });
    }
    const result = await fetchCustomerRecentOrders(
      admin,
      settings,
      loggedInCustomerGid
    );
    if (result.error) {
      return Response.json(
        { error: result.error },
        { status: result.status }
      );
    }
    return Response.json(result);
  }

  return Response.json({ error: "Unknown endpoint" }, { status: 404 });
};

export const action = async ({ request }) => {
  const url = new URL(request.url);
  const path = url.pathname;

  const { admin, session } = await authenticate.public.appProxy(request);

  if (!session || !admin) {
    return Response.json(
      { error: "Unauthorized: Missing shop session" },
      { status: 401 }
    );
  }

  const shop = session.shop;
  const settings = await getOrCreateShopSettings(shop);

  let body;
  try {
    const text = await request.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // 1. Cancel Order Action
  if (path.endsWith("/cancel")) {
    const result = await cancelOrderAction(admin, shop, settings, {
      orderId: body.orderId,
      orderName: body.orderName,
      customerEmail: body.customerEmail,
      reason: body.reason,
    });
    return Response.json(result, { status: result.status });
  }

  // 2. Edit Shipping Address Action
  if (path.endsWith("/edit-address")) {
    const result = await updateAddressAction(admin, shop, settings, {
      orderId: body.orderId,
      orderName: body.orderName,
      customerEmail: body.customerEmail,
      shippingAddress: body.shippingAddress,
    });
    return Response.json(result, { status: result.status });
  }

  return Response.json({ error: "Unknown action endpoint" }, { status: 404 });
};
