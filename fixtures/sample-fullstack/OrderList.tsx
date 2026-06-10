import { useState, useEffect } from "react";
import OrderRow from "./OrderRow";
import { useOrders } from "./useOrders";

export default function OrderList() {
  const [orders, setOrders] = useState([]);
  const count = useOrders();
  useEffect(() => { fetch("/api/orders/123").then(r => r.json()).then(setOrders); }, []);
  return <div className="orders">{count}<OrderRow /></div>;
}
