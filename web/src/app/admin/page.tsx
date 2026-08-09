import { redirect } from "next/navigation";

/** /admin has no dashboard of its own; orders are what needs attention daily. */
export default function AdminIndex() {
  redirect("/admin/orders");
}
