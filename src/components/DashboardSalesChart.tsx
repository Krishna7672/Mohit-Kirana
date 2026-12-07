import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatINR } from '../utils/formatters';

export interface ChartPoint {
  label: string;
  date?: string;
  sales: number;
  refunds: number;
}

export const DashboardSalesChart: React.FC<{ data: ChartPoint[] }> = ({ data }) => {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#006c49" stopOpacity={0.4} />
            <stop offset="95%" stopColor="#006c49" stopOpacity={0.0} />
          </linearGradient>
          <linearGradient id="colorRefunds" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#ba1a1a" stopOpacity={0.4} />
            <stop offset="95%" stopColor="#ba1a1a" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#c0c9c0" opacity={0.3} />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis
          tick={{ fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(val) => `₹${val}`}
        />
        <Tooltip
          formatter={(val: unknown) => [formatINR(Number(val) || 0)]}
          contentStyle={{
            backgroundColor: '#131b2e',
            color: '#fff',
            borderRadius: '12px',
            fontSize: '12px',
            border: '1px solid #707971',
          }}
        />
        <Area
          type="monotone"
          dataKey="sales"
          name="Sales Revenue"
          stroke="#006c49"
          strokeWidth={2.5}
          fillOpacity={1}
          fill="url(#colorSales)"
        />
        <Area
          type="monotone"
          dataKey="refunds"
          name="Refunds & Returns"
          stroke="#ba1a1a"
          strokeWidth={2}
          fillOpacity={1}
          fill="url(#colorRefunds)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};
