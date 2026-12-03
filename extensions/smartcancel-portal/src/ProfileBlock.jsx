import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';
import {
  useAuthenticatedAccountCustomer,
  useSessionToken,
  useExtensionEditor,
} from '@shopify/ui-extensions/customer-account/preact';
import { callPortalApi, OrderSelfServePanel } from './OrderSelfServePanel.jsx';

export default async () => {
  render(<ProfileBlock />, document.body);
};

const EDITOR_SAMPLE_ORDER = {
  orderId: 'preview',
  orderName: '#1001',
  eligibleForCancel: true,
  eligibleForAddressEdit: true,
  remainingMinutes: 60,
  windowMinutes: 60,
  reasons: [
    'Ordered by mistake',
    'Changed my mind',
    'Wrong shipping address',
    'Other',
  ],
  shippingAddress: {
    name: 'Customer Preview',
    address1: '123 Market St',
    address2: '',
    city: 'San Francisco',
    province: 'CA',
    zip: '94105',
    country: 'United States',
  },
  retentionOffer: { enabled: false },
};

function ProfileBlock() {
  const customer = useAuthenticatedAccountCustomer();
  const sessionToken = useSessionToken();
  const editor = useExtensionEditor();

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async (opts = {}) => {
    const silent = Boolean(opts?.silent);
    if (!customer?.id && editor) {
      setOrders([EDITOR_SAMPLE_ORDER]);
      setLoading(false);
      return;
    }

    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await callPortalApi(
        sessionToken,
        '/api/customer-account/orders'
      );
      const list = Array.isArray(data?.orders) ? data.orders : [];
      if (list.length === 0 && editor) {
        setOrders([EDITOR_SAMPLE_ORDER]);
      } else {
        setOrders(list);
      }
    } catch (err) {
      if (editor) {
        setOrders([EDITOR_SAMPLE_ORDER]);
      } else if (!silent) {
        setError(err?.message || 'Unable to load recent orders.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [customer?.id, sessionToken, editor]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const activeOrders = orders.filter(
    (o) => o.eligibleForCancel || o.eligibleForAddressEdit
  );
  const displayOrder = activeOrders[0] || orders[0];

  return (
    <s-section heading="SmartCancel Order Self-Serve">
      {loading ? (
        <s-stack direction="inline" gap="small" alignItems="center">
          <s-spinner size="small" accessibilityLabel="Loading recent orders" />
          <s-text color="subdued">Checking your recent orders...</s-text>
        </s-stack>
      ) : error ? (
        <s-banner tone="warning">
          <s-text>{error}</s-text>
        </s-banner>
      ) : displayOrder ? (
        <OrderSelfServePanel
          orderData={displayOrder}
          sessionTokenApi={sessionToken}
          isPreview={Boolean(editor) && displayOrder.orderId === 'preview'}
          onOrderUpdated={loadOrders}
        />
      ) : (
        <s-banner tone="info">
          <s-text>
            You have no recent orders eligible for cancellation or address changes.
          </s-text>
        </s-banner>
      )}
    </s-section>
  );
}
