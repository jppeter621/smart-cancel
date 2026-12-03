import { authenticate, unauthenticated } from "../shopify.server";
import {
  buildOrderEligibility,
  cancelOrderAction,
  fetchCustomerRecentOrders,
  fetchOrderForCustomer,
  getOrCreateShopSettings,
  normalizeShopDomain,
  updateAddressAction,
} from "../services/order-portal.server";

function extractCustomerGid(sub) {
  if (!sub) return null;
  const str = String(sub).trim();
  if (!str) return null;
  if (str.startsWith("gid://shopify/Customer/")) return str;
  if (/^\d+$/.test(str)) return `gid://shopify/Customer/${str}`;
  return null;
}

export const loader = async ({ request }) => {
  const { cors, sessionToken } = await authenticate.public.customerAccount(
    request
  );
  const url = new URL(request.url);
  const path = url.pathname;

  const shop = normalizeShopDomain(sessionToken.dest);
  if (!shop) {
    return cors(Response.json({ error: "Missing shop in token" }, { status: 400 }));
  }

  const customerGid = extractCustomerGid(sessionToken.sub);

  try {
    const { admin } = await unauthenticated.admin(shop);
    const settings = await getOrCreateShopSettings(shop);

    if (path.endsWith("/eligibility")) {
      const rawOrderId = url.searchParams.get("order_id");
      if (!rawOrderId) {
        return cors(
          Response.json({ error: "Missing order_id parameter" }, { status: 400 })
        );
      }

      const fetched = await fetchOrderForCustomer(
        admin,
        rawOrderId,
        customerGid
      );
      if (fetched.error) {
        return cors(
          Response.json({ error: fetched.error }, { status: fetched.status })
        );
      }

      return cors(Response.json(buildOrderEligibility(fetched.order, settings)));
    }

    if (path.endsWith("/orders")) {
      if (!customerGid) {
        return cors(Response.json({ orders: [], authenticated: false }));
      }

      const result = await fetchCustomerRecentOrders(
        admin,
        settings,
        customerGid
      );
      if (result.error) {
        return cors(
          Response.json({ error: result.error }, { status: result.status })
        );
      }
      return cors(Response.json({ orders: result.orders, authenticated: true }));
    }

    return cors(Response.json({ error: "Unknown endpoint" }, { status: 404 }));
  } catch (err) {
    console.error("[api.customer-account loader] Error:", err?.message);
    return cors(
      Response.json(
        { error: err?.message || "Failed to load order data" },
        { status: 500 }
      )
    );
  }
};

export const action = async ({ request }) => {
  const { cors, sessionToken } = await authenticate.public.customerAccount(
    request
  );
  const url = new URL(request.url);
  const path = url.pathname;

  const shop = normalizeShopDomain(sessionToken.dest);
  if (!shop) {
    return cors(Response.json({ error: "Missing shop in token" }, { status: 400 }));
  }

  const customerGid = extractCustomerGid(sessionToken.sub);

  let body;
  try {
    const text = await request.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    return cors(Response.json({ error: "Invalid JSON payload" }, { status: 400 }));
  }

  try {
    const { admin } = await unauthenticated.admin(shop);
    const settings = await getOrCreateShopSettings(shop);

    if (path.endsWith("/cancel")) {
      const result = await cancelOrderAction(admin, shop, settings, {
        orderId: body.orderId,
        orderName: body.orderName,
        customerEmail: body.customerEmail,
        reason: body.reason,
        expectedCustomerGid: customerGid,
      });
      return cors(Response.json(result, { status: result.status }));
    }

    if (path.endsWith("/edit-address")) {
      const result = await updateAddressAction(admin, shop, settings, {
        orderId: body.orderId,
        orderName: body.orderName,
        customerEmail: body.customerEmail,
        shippingAddress: body.shippingAddress,
        expectedCustomerGid: customerGid,
      });
      return cors(Response.json(result, { status: result.status }));
    }

    return cors(
      Response.json({ error: "Unknown action endpoint" }, { status: 404 })
    );
  } catch (err) {
    console.error("[api.customer-account action] Error:", err?.message);
    return cors(
      Response.json(
        { success: false, error: err?.message || "Server error" },
        { status: 500 }
      )
    );
  }
};
