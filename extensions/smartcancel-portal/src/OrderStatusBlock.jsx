import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';
import {
  useOrder,
  useSessionToken,
  useExtensionEditor,
} from '@shopify/ui-extensions/customer-account/preact';
import { callPortalApi, OrderSelfServePanel } from './OrderSelfServePanel.jsx';

export default async () => {
  render(<OrderStatusBlock />, document.body);
};

function buildEditorSampleOrder(order) {
  return {
    orderId: order?.id || 'preview',
    orderName: order?.name || '#1001',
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
}

function OrderStatusBlock() {
  const order = useOrder();
  const sessionToken = useSessionToken();
  const editor = useExtensionEditor();

  const [loading, setLoading] = useState(true);
  const [eligibility, setEligibility] = useState(null);
  const [isEditorSample, setIsEditorSample] = useState(false);
  const [error, setError] = useState('');

  const loadEligibility = useCallback(async (opts = {}) => {
    const silent = Boolean(opts?.silent);
    if (!order?.id) {
      if (editor) {
        setEligibility(buildEditorSampleOrder(order));
        setIsEditorSample(true);
      }
      setLoading(false);
      return;
    }

    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await callPortalApi(
        sessionToken,
        `/api/customer-account/eligibility?order_id=${encodeURIComponent(order.id)}`
      );
      setEligibility(data);
      setIsEditorSample(false);
    } catch (err) {
      if (editor) {
        setEligibility(buildEditorSampleOrder(order));
        setIsEditorSample(true);
      } else if (!silent) {
        setError(err?.message || 'Unable to verify order self-service eligibility.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [order?.id, sessionToken, editor]);

  useEffect(() => {
    loadEligibility();
  }, [loadEligibility]);

  return (
    <s-section heading="SmartCancel Order Self-Serve">
      {loading ? (
        <s-stack direction="inline" gap="small" alignItems="center">
          <s-spinner size="small" accessibilityLabel="Checking order eligibility" />
          <s-text color="subdued">Checking self-service eligibility...</s-text>
        </s-stack>
      ) : error ? (
        <s-banner tone="warning">
          <s-text>{error}</s-text>
        </s-banner>
      ) : eligibility ? (
        <OrderSelfServePanel
          orderData={eligibility}
          sessionTokenApi={sessionToken}
          isPreview={Boolean(editor) && isEditorSample}
          onOrderUpdated={loadEligibility}
        />
      ) : (
        <s-banner tone="info">
          <s-text>Order details are loading. Refresh if this persists.</s-text>
        </s-banner>
      )}
    </s-section>
  );
}
