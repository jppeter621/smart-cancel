(function () {
  if (window.__smartCancelInitialized) return;
  window.__smartCancelInitialized = true;

  let activeRoot = null;

  function getModal(id) {
    return document.getElementById(id);
  }

  function ensureModalsExist() {
    if (getModal("smartcancel-cancel-modal") && getModal("smartcancel-address-modal")) {
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <div id="smartcancel-cancel-modal" class="smartcancel-modal-overlay">
        <div class="smartcancel-modal">
          <div class="smartcancel-modal-header">
            <h3 id="smartcancel-cancel-modal-title" style="margin: 0; font-size: 18px;">Cancel Order</h3>
            <button type="button" class="smartcancel-modal-close" onclick="closeSmartCancelModal()">&times;</button>
          </div>
          <div id="smartcancel-retention-banner" class="smartcancel-retention-banner" style="display: none;">
            <strong>Wait! Would you like to keep your order?</strong>
            <p style="margin: 6px 0 0; font-size: 13px;">Use this exclusive discount code on your next purchase:</p>
            <span id="smartcancel-retention-code" class="smartcancel-discount-pill">KEEP10</span>
          </div>
          <div class="smartcancel-form-group">
            <label class="smartcancel-label" for="smartcancel-reason-select">Please tell us why you are cancelling:</label>
            <select id="smartcancel-reason-select" class="smartcancel-select">
              <option value="Ordered by mistake">Ordered by mistake</option>
              <option value="Changed my mind">Changed my mind</option>
              <option value="Shipping time is too long">Shipping time is too long</option>
              <option value="Found a better price">Found a better price</option>
              <option value="Wrong shipping address">Wrong shipping address</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 16px;">
            <button type="button" class="smartcancel-btn" onclick="closeSmartCancelModal()">Keep My Order</button>
            <button type="button" id="smartcancel-confirm-cancel-btn" class="smartcancel-btn smartcancel-btn-danger" onclick="confirmCancellation()">Confirm Cancellation</button>
          </div>
        </div>
      </div>
      <div id="smartcancel-address-modal" class="smartcancel-modal-overlay">
        <div class="smartcancel-modal">
          <div class="smartcancel-modal-header">
            <h3 style="margin: 0; font-size: 18px;">Edit Shipping Address</h3>
            <button type="button" class="smartcancel-modal-close" onclick="closeSmartAddressModal()">&times;</button>
          </div>
          <div class="smartcancel-form-group">
            <label class="smartcancel-label">Full Name</label>
            <input type="text" id="smartcancel-addr-name" class="smartcancel-input" placeholder="e.g. John Doe">
          </div>
          <div class="smartcancel-form-group">
            <label class="smartcancel-label">Street Address</label>
            <input type="text" id="smartcancel-addr-1" class="smartcancel-input" placeholder="123 Main St">
          </div>
          <div class="smartcancel-form-group">
            <label class="smartcancel-label">Apartment, suite, etc. (optional)</label>
            <input type="text" id="smartcancel-addr-2" class="smartcancel-input" placeholder="Apt 4B">
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div class="smartcancel-form-group">
              <label class="smartcancel-label">City</label>
              <input type="text" id="smartcancel-addr-city" class="smartcancel-input" placeholder="City">
            </div>
            <div class="smartcancel-form-group">
              <label class="smartcancel-label">State / Province</label>
              <input type="text" id="smartcancel-addr-province" class="smartcancel-input" placeholder="State / Province">
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div class="smartcancel-form-group">
              <label class="smartcancel-label">Postal / ZIP Code</label>
              <input type="text" id="smartcancel-addr-zip" class="smartcancel-input" placeholder="10001">
            </div>
            <div class="smartcancel-form-group">
              <label class="smartcancel-label">Country</label>
              <input type="text" id="smartcancel-addr-country" class="smartcancel-input" placeholder="United States">
            </div>
          </div>
          <div style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 16px;">
            <button type="button" class="smartcancel-btn" onclick="closeSmartAddressModal()">Cancel</button>
            <button type="button" id="smartcancel-submit-address-btn" class="smartcancel-btn smartcancel-btn-primary" onclick="confirmAddressUpdate()">Save New Address</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrapper);
  }

  function resolveActiveRoot(triggerEl) {
    if (triggerEl && typeof triggerEl.closest === "function") {
      const closestRoot = triggerEl.closest(".smartcancel-container");
      if (closestRoot) {
        activeRoot = closestRoot;
        return closestRoot;
      }
    }
    return activeRoot || document.querySelector(".smartcancel-container");
  }

  window.openSmartCancelModal = function (triggerEl) {
    ensureModalsExist();
    const root = resolveActiveRoot(triggerEl);
    const titleEl = document.getElementById("smartcancel-cancel-modal-title");
    if (titleEl && root) {
      const orderName = root.getAttribute("data-order-name");
      titleEl.textContent = orderName
        ? `Cancel Order ${orderName}`
        : "Cancel Order #1001 (Sample)";
    }
    const modal = getModal("smartcancel-cancel-modal");
    if (modal) modal.classList.add("active");
  };

  window.closeSmartCancelModal = function () {
    const modal = getModal("smartcancel-cancel-modal");
    if (modal) modal.classList.remove("active");
  };

  window.openSmartAddressModal = function (triggerEl) {
    ensureModalsExist();
    resolveActiveRoot(triggerEl);
    const modal = getModal("smartcancel-address-modal");
    if (modal) modal.classList.add("active");
  };

  window.closeSmartAddressModal = function () {
    const modal = getModal("smartcancel-address-modal");
    if (modal) modal.classList.remove("active");
  };

  window.confirmOrderCancellation = function () {
    const root = resolveActiveRoot();
    const orderId = root?.getAttribute("data-order-id");
    const orderName = root?.getAttribute("data-order-name");
    const customerEmail = root?.getAttribute("data-customer-email");
    const reasonSelect = document.getElementById("smartcancel-reason-select");
    const reason = reasonSelect ? reasonSelect.value : "Customer cancelled";

    if (!orderId) {
      alert(
        "✅ [Demo Preview Mode] Order cancellation simulated successfully!\n\nOn live customer orders, this cancels the order, restocks inventory, and issues a refund via Shopify Admin API."
      );
      window.closeSmartCancelModal();
      return;
    }

    const btn = document.getElementById("smartcancel-confirm-cancel-btn");
    if (btn) {
      btn.disabled = true;
      btn.innerText = "Processing Cancellation...";
    }

    fetch("/apps/smartcancel/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId,
        orderName,
        customerEmail,
        reason,
      }),
    })
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          alert("Your order has been successfully cancelled and refunded.");
          window.location.reload();
        } else {
          alert("Cancellation failed: " + (res.error || "Please contact store support."));
          if (btn) {
            btn.disabled = false;
            btn.innerText = "Confirm Cancellation";
          }
        }
      })
      .catch(() => {
        alert("Error processing cancellation. Please contact support.");
        if (btn) {
          btn.disabled = false;
          btn.innerText = "Confirm Cancellation";
        }
      });
  };

  window.confirmCancellation = window.confirmOrderCancellation;

  window.confirmAddressUpdate = function () {
    const root = resolveActiveRoot();
    const orderId = root?.getAttribute("data-order-id");
    const orderName = root?.getAttribute("data-order-name");
    const customerEmail = root?.getAttribute("data-customer-email");

    const getVal = (id) => document.getElementById(id)?.value?.trim() || "";

    const shippingAddress = {
      name: getVal("smartcancel-addr-name"),
      address1: getVal("smartcancel-addr-1"),
      address2: getVal("smartcancel-addr-2"),
      city: getVal("smartcancel-addr-city"),
      zip: getVal("smartcancel-addr-zip"),
      province: getVal("smartcancel-addr-province"),
      country: getVal("smartcancel-addr-country"),
    };

    if (!shippingAddress.address1 || !shippingAddress.city || !shippingAddress.zip) {
      alert("Please fill in Street Address, City, and Postal/ZIP code.");
      return;
    }

    if (!orderId) {
      alert(
        "✅ [Demo Preview Mode] Shipping address updated successfully!\n\nOn live customer orders, this immediately updates the shipping address in Shopify."
      );
      window.closeSmartAddressModal();
      return;
    }

    const btn = document.getElementById("smartcancel-submit-address-btn");
    if (btn) {
      btn.disabled = true;
      btn.innerText = "Updating Address...";
    }

    fetch("/apps/smartcancel/edit-address", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId,
        orderName,
        customerEmail,
        shippingAddress,
      }),
    })
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          alert("Your shipping address has been updated successfully!");
          window.location.reload();
        } else {
          alert("Failed to update address: " + (res.error || "Please contact support."));
          if (btn) {
            btn.disabled = false;
            btn.innerText = "Save New Address";
          }
        }
      })
      .catch(() => {
        alert("Error updating address. Please contact store support.");
        if (btn) {
          btn.disabled = false;
          btn.innerText = "Save New Address";
        }
      });
  };

  function repositionPortal(root) {
    if (!root || root.parentElement !== document.body) return;

    const targets = [
      ".customer.order",
      ".customer.account",
      "[data-order-details]",
      "[data-customer-orders]",
      ".order-details",
      ".account-orders",
      ".main__content",
      ".content-box",
      ".step__sections",
      "main .page-width",
      "main",
      "#MainContent",
    ];

    for (const selector of targets) {
      const target = document.querySelector(selector);
      if (target) {
        target.insertBefore(root, target.firstChild);
        return;
      }
    }
  }

  function populateModalData(data) {
    ensureModalsExist();

    const reasonSelect = document.getElementById("smartcancel-reason-select");
    if (reasonSelect && Array.isArray(data.reasons) && data.reasons.length > 0) {
      reasonSelect.innerHTML = data.reasons
        .map((r) => `<option value="${r.replace(/"/g, "&quot;")}">${r}</option>`)
        .join("");
    }

    const retentionBanner = document.getElementById("smartcancel-retention-banner");
    if (retentionBanner) {
      if (data.retentionOffer && data.retentionOffer.enabled) {
        retentionBanner.style.display = "block";
        const codeElem = document.getElementById("smartcancel-retention-code");
        if (codeElem) codeElem.innerText = data.retentionOffer.code;
      } else {
        retentionBanner.style.display = "none";
      }
    }

    if (data.shippingAddress) {
      const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.value = v || "";
      };
      const fullName =
        data.shippingAddress.name ||
        [data.shippingAddress.firstName, data.shippingAddress.lastName]
          .filter(Boolean)
          .join(" ");
      setVal("smartcancel-addr-name", fullName);
      setVal("smartcancel-addr-1", data.shippingAddress.address1);
      setVal("smartcancel-addr-2", data.shippingAddress.address2);
      setVal("smartcancel-addr-city", data.shippingAddress.city);
      setVal("smartcancel-addr-zip", data.shippingAddress.zip);
      setVal("smartcancel-addr-province", data.shippingAddress.province);
      setVal("smartcancel-addr-country", data.shippingAddress.country);
    }
  }

  function renderPortal(root, data) {
    const badgeElem = root.querySelector(".smartcancel-badge");
    const actionsElem = root.querySelector(".smartcancel-actions");

    if (data.orderName && !root.getAttribute("data-order-name")) {
      root.setAttribute("data-order-name", data.orderName);
    }

    if (!data.eligibleForCancel && !data.eligibleForAddressEdit) {
      if (badgeElem) {
        badgeElem.className = "smartcancel-badge expired";
        badgeElem.textContent =
          data.cancelDisabledReason ||
          data.addressEditDisabledReason ||
          "Self-service window closed";
      }
      if (actionsElem) actionsElem.style.display = "none";
      return;
    }

    if (badgeElem) {
      const hours = Math.floor(data.remainingMinutes / 60);
      const mins = data.remainingMinutes % 60;
      const timeLabel =
        hours > 0
          ? `${hours}h ${mins}m left to edit or cancel`
          : `${data.remainingMinutes} minutes left to edit or cancel`;

      badgeElem.className =
        data.remainingMinutes <= 15
          ? "smartcancel-badge warning"
          : "smartcancel-badge";
      badgeElem.innerHTML = `
        <span class="smartcancel-pulse"></span>
        <span>${timeLabel}</span>
      `;
    }

    if (actionsElem) actionsElem.style.display = "flex";

    populateModalData(data);

    const cancelBtn = root.querySelector(".smartcancel-open-cancel-btn");
    if (cancelBtn) {
      cancelBtn.style.display = data.eligibleForCancel ? "inline-flex" : "none";
    }

    const editBtn = root.querySelector(".smartcancel-open-address-btn");
    if (editBtn) {
      editBtn.style.display = data.eligibleForAddressEdit ? "inline-flex" : "none";
    }
  }

  function loadOrderForRoot(root) {
    let orderId = root.getAttribute("data-order-id");
    let orderName = root.getAttribute("data-order-name");
    let customerEmail = root.getAttribute("data-customer-email");

    if (!orderId) {
      if (window.Shopify?.checkout?.order_id) {
        orderId = String(window.Shopify.checkout.order_id);
      } else if (window.Shopify?.checkout?.id) {
        orderId = String(window.Shopify.checkout.id);
      } else if (window.Shopify?.order?.id) {
        orderId = String(window.Shopify.order.id);
      } else {
        const params = new URLSearchParams(window.location.search);
        orderId = params.get("order_id") || params.get("order") || params.get("id");
      }

      if (orderId) {
        root.setAttribute("data-order-id", orderId);
        root.style.display = "block";
      }
    }

    if (!orderName && window.Shopify?.checkout?.order_name) {
      root.setAttribute("data-order-name", window.Shopify.checkout.order_name);
    }
    if (!customerEmail && window.Shopify?.checkout?.email) {
      root.setAttribute("data-customer-email", window.Shopify.checkout.email);
    }

    repositionPortal(root);

    if (!orderId) {
      const customerId = root.getAttribute("data-customer-id");
      if (!customerId) return;

      fetch("/apps/smartcancel/customer-orders")
        .then((res) => res.json())
        .then((payload) => {
          const orders = payload?.orders || [];
          const best =
            orders.find((o) => o.eligibleForCancel || o.eligibleForAddressEdit) ||
            orders[0];
          if (!best) return;
          root.setAttribute("data-order-id", best.orderId);
          root.setAttribute("data-order-name", best.orderName);
          root.style.display = "block";
          renderPortal(root, best);
        })
        .catch(() => {});
      return;
    }

    fetch(`/apps/smartcancel/eligibility?order_id=${encodeURIComponent(orderId)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          console.warn("[SmartCancel]", data.error);
          const badgeElem = root.querySelector(".smartcancel-badge");
          if (badgeElem) {
            badgeElem.className = "smartcancel-badge expired";
            badgeElem.textContent = data.error;
          }
          return;
        }
        renderPortal(root, data);
      })
      .catch((err) => {
        console.error("[SmartCancel] Failed to load eligibility:", err);
        const badgeElem = root.querySelector(".smartcancel-badge");
        if (badgeElem) {
          badgeElem.className = "smartcancel-badge expired";
          badgeElem.textContent = "Eligibility check unavailable";
        }
      });
  }

  function initSmartCancel() {
    ensureModalsExist();
    const roots = Array.from(document.querySelectorAll(".smartcancel-container"));
    if (roots.length === 0) return;

    const hasSectionBlock = roots.some(
      (r) => r.getAttribute("data-block-type") === "section"
    );

    roots.forEach((root) => {
      if (hasSectionBlock && root.getAttribute("data-block-type") === "embed") {
        root.style.display = "none";
        return;
      }
      if (!activeRoot) activeRoot = root;
      if (root.classList.contains("smartcancel-design-preview")) return;
      loadOrderForRoot(root);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSmartCancel);
  } else {
    initSmartCancel();
  }
})();
