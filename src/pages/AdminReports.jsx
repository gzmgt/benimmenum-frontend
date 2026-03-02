import React, { useEffect, useState } from 'react';
import api from '../api';

const AdminReports = () => {
    const [reports, setReports] = useState([]);
    const [selectedMonth, setSelectedMonth] = useState(null);
    const [details, setDetails] = useState([]);
    const [loadingDetails, setLoadingDetails] = useState(false);

    useEffect(() => {
        api.get('/reports/monthly').then(res => setReports(res.data));
    }, []);

    const handleRowClick = async (month) => {
        setSelectedMonth(month);
        setLoadingDetails(true);
        try {
            const res = await api.get(`/reports/monthly-details?month=${month}`);
            setDetails(res.data);
        } catch (error) {
            console.error("Detaylar alınamadı", error);
        } finally {
            setLoadingDetails(false);
        }
    };

    const handleCloseModal = () => {
        setSelectedMonth(null);
        setDetails([]);
    };

    return (
        <div className="space-y-8 relative">
            <h2 className="text-3xl font-bold text-gray-800">Satış Raporları</h2>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                    <h3 className="font-bold text-gray-700">Aylık Satış Özeti</h3>
                </div>
                {reports.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">Henüz satış verisi yok.</div>
                ) : (
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Ay</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Toplam Sipariş</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Toplam Ciro</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200 cursor-pointer">
                            {reports.map((row, idx) => (
                                <tr key={idx} onClick={() => handleRowClick(row.month)} className="hover:bg-blue-50 transition-colors">
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-blue-600 underline decoration-dotted">{row.month}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{row.order_count} Adet</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600 font-bold">{parseFloat(row.total_sales || 0).toFixed(2)} TL</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* DETAY MODALI */}
            {selectedMonth && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
                        <div className="p-6 border-b border-gray-200 flex justify-between items-center bg-gray-50 rounded-t-2xl">
                            <h3 className="text-xl font-bold text-gray-800">{selectedMonth} Detayları</h3>
                            <button onClick={handleCloseModal} className="text-gray-500 hover:text-gray-800 text-2xl font-bold">&times;</button>
                        </div>

                        <div className="p-6 overflow-y-auto flex-1 bg-gray-50/50">
                            {loadingDetails ? (
                                <div className="text-center py-10 text-gray-500">Yükleniyor...</div>
                            ) : details.length === 0 ? (
                                <div className="text-center py-10 text-gray-500">Bu ay için detay verisi bulunamadı.</div>
                            ) : (
                                <div className="space-y-4">
                                    {details.map(order => (
                                        <div key={order.id} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                                            <div className="flex justify-between items-start mb-3 pb-3 border-b border-gray-100">
                                                <div>
                                                    <span className="font-bold text-gray-700 block">Sipariş #{order.id}</span>
                                                    <span className="text-xs text-gray-400">{new Date(order.created_at).toLocaleString('tr-TR')}</span>
                                                </div>
                                                <div className="text-right">
                                                    <span className="font-bold text-green-600 text-lg block">{order.total_amount} TL</span>
                                                    <span className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-600">{order.payment_method === 'credit_card' ? 'Kredi Kartı' : 'Nakit'}</span>
                                                </div>
                                            </div>

                                            <div className="bg-gray-50 p-3 rounded-lg">
                                                <h5 className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">Ürünler</h5>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {order.items.map((item, i) => (
                                                        <div key={i} className="flex justify-between text-sm">
                                                            <span className="text-gray-700">{item.quantity}x {item.name}</span>
                                                            <span className="text-gray-400 text-xs">{item.price} TL</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                            {order.table_name && (
                                                <div className="mt-2 text-right">
                                                    <span className="text-xs text-orange-500 font-bold">{order.table_name}</span>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminReports;
