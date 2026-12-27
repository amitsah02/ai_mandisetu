import { Form, Resource } from "./MarketUI";

export default function Notifications() {
  return <Resource path="insights/notifications">{({ notifications }, mutate) => <>
    <h2>Notifications</h2>
    {!notifications.length && <p>No notifications yet.</p>}
    {notifications.some(n => !n.read) &&
      <Form label="Mark all read" submit={() => mutate("insights/notifications", {}, "PATCH")} />}
    {notifications.map(n => <p key={n._id} className={n.read ? "" : "notice"}>
      {new Date(n.createdAt).toLocaleString()} · {n.message}
    </p>)}
  </>}</Resource>;
}
