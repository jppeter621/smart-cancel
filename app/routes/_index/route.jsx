import { redirect, Form, useActionData, useLoaderData } from "react-router";
import { login } from "../../shopify.server";
import { loginErrorMessage } from "./error.server";
import styles from "./styles.module.css";

export const loader = async ({ request }) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export const action = async ({ request }) => {
  const errors = loginErrorMessage(await login(request));

  return { errors };
};

export default function App() {
  const { showForm } = useLoaderData();
  const actionData = useActionData();
  const errors = actionData?.errors;

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>SmartCancel — Self-Serve Order Edit &amp; Cancel</h1>
        <p className={styles.text}>
          Empower your Shopify customers to cancel accidental orders and correct
          shipping addresses within a configurable time lock before fulfillment.
        </p>
        {showForm && (
          <Form className={styles.form} method="post">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" />
              <span>{errors?.shop ?? "e.g: my-shop-domain.myshopify.com"}</span>
            </label>
            <button className={styles.button} type="submit">
              Open App in Shopify Admin
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Self-Service Address Correction</strong>. Customers can fix
            typos or apartment numbers before shipment, reducing return-to-sender
            fees.
          </li>
          <li>
            <strong>Automated Order Cancellation &amp; Restock</strong>.
            Instant order cancellation, inventory restocking, and refunds via
            Shopify Admin API.
          </li>
          <li>
            <strong>Time-Lock &amp; Fulfillment Safeguards</strong>. Enforces
            your exact edit window (15m to 24h) and locks fulfilled orders
            automatically.
          </li>
        </ul>
      </div>
    </div>
  );
}
