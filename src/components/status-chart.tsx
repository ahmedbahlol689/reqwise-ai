"use client";
import { useTranslator } from "@/components/preferences";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export function StatusChart({ data }: { data: { name: string; value: number }[] }) {
  const t = useTranslator();
const colors = ["#3b5bdb", "#7c3aed", "#94a3b8"];
  if (data.every((item) => item.value === 0)) return <div className="empty" style={{ padding:"28px 0" }}>{t("Create a project to see its status mix.")}</div>;
  return <div style={{ height:190 }}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={47} outerRadius={70} paddingAngle={3}>{data.map((item,index) => <Cell key={item.name} fill={colors[index]} />)}</Pie><Tooltip formatter={(value) => [value, t("Projects")]} /></PieChart></ResponsiveContainer><div style={{ display:"flex", justifyContent:"center", gap:10, flexWrap:"wrap" }}>{data.map((item,index) => <span key={item.name} style={{ fontSize:11,color:"#64748b" }}><i style={{ display:"inline-block",width:7,height:7,borderRadius:9,background:colors[index],marginRight:4 }} />{item.name} ({item.value})</span>)}</div></div>;
}
