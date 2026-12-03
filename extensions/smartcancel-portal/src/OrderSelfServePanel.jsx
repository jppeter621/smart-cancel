import '@shopify/ui-extensions/preact';
import { useState, useEffect } from 'preact/hooks';

export const APP_BASE_URL = 'https://smart-cancel.vercel.app';

/**
 * Performs an authenticated request to the SmartCancel backend using a Shopify session token.
 */
export async function callPortalApi(sessionTokenApi, path, options = {}) {
  const token = await sessionTokenApi.get();
  const response = await fetch(`${APP_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

/**
 * Formats remaining minutes cleanly for customer display.
 */
function formatRemainingTime(minutes) {
  const mins = Math.max(0, Number(minutes) || 0);
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours > 0) {
    return `${hours}h ${rem}m remaining to edit shipping address or cancel this order.`;
  }
  return `${mins} minutes remaining to edit shipping address or cancel this order.`;
}

/**
 * Shared self-service panel for canceling an order or updating its shipping address.
 */
export function OrderSelfServePanel({
  orderData,
  sessionTokenApi,
  isPreview = false,
  onOrderUpdated,
}) {
  const [mode, setMode] = useState('idle'); // 'idle' | 'edit' | 'cancel'
  const [submitting, setSubmitting] = useState(false);
  const [cancelledLocally, setCancelledLocally] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedReason, setSelectedReason] = useState(
    (orderData.reasons && orderData.reasons[0]) || 'Ordered by mistake'
  );
  const [address, setAddress] = useState({
    name:
      orderData.shippingAddress?.name ||
      [orderData.shippingAddress?.firstName, orderData.shippingAddress?.lastName]
        .filter(Boolean)
        .join(' '),
    address1: orderData.shippingAddress?.address1 || '',
    address2: orderData.shippingAddress?.address2 || '',
    city: orderData.shippingAddress?.city || '',
    province: orderData.shippingAddress?.province || '',
    zip: orderData.shippingAddress?.zip || '',
    country: orderData.shippingAddress?.country || '',
  });

  useEffect(() => {
    setCancelledLocally(false);
  }, [orderData.orderId]);

  useEffect(() => {
    setAddress({
      name:
        orderData.shippingAddress?.name ||
        [orderData.shippingAddress?.firstName, orderData.shippingAddress?.lastName]
          .filter(Boolean)
          .join(' '),
      address1: orderData.shippingAddress?.address1 || '',
      address2: orderData.shippingAddress?.address2 || '',
      city: orderData.shippingAddress?.city || '',
      province: orderData.shippingAddress?.province || '',
      zip: orderData.shippingAddress?.zip || '',
      country: orderData.shippingAddress?.country || '',
    });
    if (orderData.reasons && orderData.reasons.length > 0) {
      setSelectedReason(orderData.reasons[0]);
    }
  }, [orderData.orderId, orderData.shippingAddress, orderData.reasons]);

  const handleSaveAddress = async () => {
    if (!address.address1.trim() || !address.city.trim() || !address.zip.trim()) {
      setErrorMsg('Please enter Street Address, City, and Postal/ZIP code.');
      return;
    }

    setErrorMsg('');
    setNotice('');

    if (isPreview) {
      setMode('idle');
      setNotice('Preview: Shipping address saved.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await callPortalApi(
        sessionTokenApi,
        '/api/customer-account/edit-address',
        {
          method: 'POST',
          body: {
            orderId: orderData.orderId,
            orderName: orderData.orderName,
            shippingAddress: address,
          },
        }
      );
      setMode('idle');
      setNotice(res.message || 'Shipping address updated successfully.');
      if (onOrderUpdated) await onOrderUpdated({ silent: true });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to update shipping address.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    setErrorMsg('');
    setNotice('');

    if (isPreview) {
      setMode('idle');
      setCancelledLocally(true);
      setNotice('Preview: Order cancelled and queued for refund.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await callPortalApi(
        sessionTokenApi,
        '/api/customer-account/cancel',
        {
          method: 'POST',
          body: {
            orderId: orderData.orderId,
            orderName: orderData.orderName,
            reason: selectedReason,
          },
        }
      );
      setMode('idle');
      setCancelledLocally(true);
      setNotice(res.message || 'Your order has been cancelled and queued for refund.');
      if (onOrderUpdated) await onOrderUpdated({ silent: true });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to cancel order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (cancelledLocally || orderData.isAlreadyCancelled) {
    return (
      <s-box padding="base" border="base" borderRadius="base">
        <s-stack direction="block" gap="small">
          <s-heading>Order {orderData.orderName || ''}</s-heading>
          <s-banner tone="success" heading="Order Cancelled">
            <s-text>
              {notice || 'This order has been cancelled and queued for refund.'}
            </s-text>
          </s-banner>
        </s-stack>
      </s-box>
    );
  }

  const eligibleEither =
    orderData.eligibleForCancel || orderData.eligibleForAddressEdit;

  return (
    <s-box padding="base" border="base" borderRadius="base">
      <s-stack direction="block" gap="base">
        <s-stack direction="inline" gap="small" alignItems="center" justifyContent="space-between">
          <s-heading>Order {orderData.orderName || ''}</s-heading>
          {isPreview ? (
            <s-badge tone="neutral">Editor Preview</s-badge>
          ) : null}
        </s-stack>

        {notice ? (
          <s-banner tone="success">
            <s-text>{notice}</s-text>
          </s-banner>
        ) : null}

        {errorMsg ? (
          <s-banner tone="critical">
            <s-text>{errorMsg}</s-text>
          </s-banner>
        ) : null}

        {!eligibleEither ? (
          <s-banner tone="info">
            <s-text>
              {orderData.cancelDisabledReason ||
                orderData.addressEditDisabledReason ||
                'Self-service window closed.'}
            </s-text>
          </s-banner>
        ) : (
          <s-banner tone={orderData.remainingMinutes <= 15 ? 'warning' : 'success'}>
            <s-text>{formatRemainingTime(orderData.remainingMinutes)}</s-text>
          </s-banner>
        )}

        {mode === 'edit' && orderData.eligibleForAddressEdit ? (
          <s-stack direction="block" gap="small">
            <s-text color="subdued">Update your shipping address below:</s-text>
            <s-text-field
              label="Full Name"
              value={address.name}
              onInput={(e) =>
                setAddress({ ...address, name: /** @type {any} */ (e.currentTarget).value || '' })
              }
            />
            <s-text-field
              label="Street Address"
              required
              value={address.address1}
              onInput={(e) =>
                setAddress({ ...address, address1: /** @type {any} */ (e.currentTarget).value || '' })
              }
            />
            <s-text-field
              label="Apartment, suite, etc. (optional)"
              value={address.address2}
              onInput={(e) =>
                setAddress({ ...address, address2: /** @type {any} */ (e.currentTarget).value || '' })
              }
            />
            <s-text-field
              label="City"
              required
              value={address.city}
              onInput={(e) =>
                setAddress({ ...address, city: /** @type {any} */ (e.currentTarget).value || '' })
              }
            />
            <s-text-field
              label="State / Province"
              value={address.province}
              onInput={(e) =>
                setAddress({ ...address, province: /** @type {any} */ (e.currentTarget).value || '' })
              }
            />
            <s-text-field
              label="Postal / ZIP Code"
              required
              value={address.zip}
              onInput={(e) =>
                setAddress({ ...address, zip: /** @type {any} */ (e.currentTarget).value || '' })
              }
            />
            <s-text-field
              label="Country"
              value={address.country}
              onInput={(e) =>
                setAddress({ ...address, country: /** @type {any} */ (e.currentTarget).value || '' })
              }
            />
            <s-stack direction="inline" gap="small">
              <s-button
                variant="primary"
                loading={submitting}
                disabled={submitting}
                onClick={handleSaveAddress}
              >
                Save New Address
              </s-button>
              <s-button
                variant="secondary"
                disabled={submitting}
                onClick={() => {
                  setErrorMsg('');
                  setMode('idle');
                }}
              >
                Back
              </s-button>
            </s-stack>
          </s-stack>
        ) : null}

        {mode === 'cancel' && orderData.eligibleForCancel ? (
          <s-stack direction="block" gap="small">
            {orderData.retentionOffer?.enabled ? (
              <s-banner tone="info" heading="Wait! Would you like to keep your order?">
                <s-text>
                  Use discount code {orderData.retentionOffer.code} for{' '}
                  {orderData.retentionOffer.percent}% off your next purchase.
                </s-text>
              </s-banner>
            ) : null}

            <s-select
              label="Reason for cancellation"
              value={selectedReason}
              onChange={(e) =>
                setSelectedReason(/** @type {any} */ (e.currentTarget).value || 'Other')
              }
            >
              {(orderData.reasons || ['Ordered by mistake', 'Changed my mind', 'Other']).map(
                (r) => (
                  <s-option key={r} value={r}>
                    {r}
                  </s-option>
                )
              )}
            </s-select>

            <s-stack direction="inline" gap="small">
              <s-button
                variant="primary"
                tone="critical"
                loading={submitting}
                disabled={submitting}
                onClick={handleConfirmCancel}
              >
                Confirm Cancellation
              </s-button>
              <s-button
                variant="secondary"
                disabled={submitting}
                onClick={() => {
                  setErrorMsg('');
                  setMode('idle');
                }}
              >
                Keep My Order
              </s-button>
            </s-stack>
          </s-stack>
        ) : null}

        {mode === 'idle' && eligibleEither ? (
          <s-stack direction="inline" gap="small">
            {orderData.eligibleForAddressEdit ? (
              <s-button variant="secondary" onClick={() => setMode('edit')}>
                Edit Shipping Address
              </s-button>
            ) : null}
            {orderData.eligibleForCancel ? (
              <s-button
                variant="primary"
                tone="critical"
                onClick={() => setMode('cancel')}
              >
                Cancel Order
              </s-button>
            ) : null}
          </s-stack>
        ) : null}
      </s-stack>
    </s-box>
  );
}
