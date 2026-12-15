import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ORDER_STATUS_LABELS } from '../../shared/orderStateMachine.ts';
import { formatPaise } from '../../shared/pricing.ts';
import type { OrderRecord } from '../../shared/types.ts';

interface OverviewData {
  metrics: {
    totalOrders: number;
    recognizedRevenuePaise: number;
    collectedRevenuePaise: number;
    activeKitchenOrders: number;
    awaitingConfirmation: number;
  };
  recentOrders: OrderRecord[];
  bestsellers: Array<{ productName: string; unitsSold: number; revenuePaise: number }>;
}

export function AdminOverview({ onSelectOrderTab }: { onSelectOrderTab: () => void }) {
  const { apiFetch } = useApp();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiFetch(`/api/admin/overview?${qs.toString()}`);
      if (!res.ok) throw new Error('Unable to load dashboard metrics.');
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1A1817]">Kitchen Overview</h2>
          <p className="text-xs text-[#6B645D]">
            Live metrics aggregated directly from persisted orders and order line snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-[#524B44]">
            From
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="ml-1.5 px-2.5 py-1.5 text-xs bg-white border border-[#D8D2C8] rounded-md"
            />
          </label>
          <label className="text-xs text-[#524B44]">
            To
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="ml-1.5 px-2.5 py-1.5 text-xs bg-white border border-[#D8D2C8] rounded-md"
            />
          </label>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#D8D2C8] hover:bg-[#F2EFE9] rounded-md"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-[#EFECE5] rounded-lg animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
              <p className="text-xs text-[#6B645D]">Total Orders</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#1A1817] mt-1">
                {data.metrics.totalOrders}
              </p>
            </div>
            <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
              <p className="text-xs text-[#6B645D]">Awaiting Confirmation</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#C2410C] mt-1">
                {data.metrics.awaitingConfirmation}
              </p>
            </div>
            <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
              <p className="text-xs text-[#6B645D]">Recognized Revenue (Paid + COD)</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#1A1817] mt-1">
                {formatPaise(data.metrics.recognizedRevenuePaise)}
              </p>
            </div>
            <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
              <p className="text-xs text-[#6B645D]">Collected Online / Paid</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#15803D] mt-1">
                {formatPaise(data.metrics.collectedRevenuePaise)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-8 bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E0D8] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1A1817]">Recent Orders</h3>
                <button
                  type="button"
                  onClick={onSelectOrderTab}
                  className="text-xs font-semibold text-[#C2410C] hover:underline"
                >
                  Open Order Queue
                </button>
              </div>
              {data.recentOrders.length === 0 ? (
                <p className="p-6 text-sm text-[#6B645D]">
                  No orders recorded for the selected period yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF9F6] text-[#6B645D] border-b border-[#E5E0D8]">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Reference</th>
                        <th className="py-2.5 px-4 font-medium">Customer</th>
                        <th className="py-2.5 px-4 font-medium">Status</th>
                        <th className="py-2.5 px-4 font-medium">Payment</th>
                        <th className="py-2.5 px-4 font-medium text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE4]">
                      {data.recentOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-4 font-mono font-semibold text-[#1A1817]">
                            {ord.orderReference}
                          </td>
                          <td className="py-3 px-4 text-[#524B44]">{ord.guestName}</td>
                          <td className="py-3 px-4 text-[#1A1817]">
                            {ORDER_STATUS_LABELS[ord.status]}
                          </td>
                          <td className="py-3 px-4 font-mono uppercase text-[11px] text-[#524B44]">
                            {ord.paymentStatus}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold">
                            {formatPaise(ord.grandTotalPaise, ord.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="lg:col-span-4 bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E0D8]">
                <h3 className="text-sm font-semibold text-[#1A1817]">Top Dishes (Actual Sales)</h3>
              </div>
              {data.bestsellers.length === 0 ? (
                <p className="p-6 text-sm text-[#6B645D]">
                  Product rankings will populate once real orders are placed.
                </p>
              ) : (
                <ul className="divide-y divide-[#F0ECE4]">
                  {data.bestsellers.map((item) => (
                    <li
                      key={item.productName}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#1A1817] truncate">{item.productName}</p>
                        <p className="text-[#6B645D] tabular-nums">{item.unitsSold} units sold</p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold shrink-0">
                        {formatPaise(item.revenuePaise)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
