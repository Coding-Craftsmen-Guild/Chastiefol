import { useState, useEffect } from "react";
export default function OrderList() {
  const [orders, setOrders] = useState([]);
  useEffect(() => { fetch("/api/orders/123").then(r => r.json()).then(setOrders); }, []);
  return <div className="orders">{orders.length}</div>;
}
