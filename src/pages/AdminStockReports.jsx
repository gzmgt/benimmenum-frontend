import React, { useState, useEffect } from 'react';
import api from '../api';

const AdminStockReports = () => {
    const [view, setView] = useState('logs'); // 'logs' or 'usage'
    const [logs, setLogs] = useState([]);
    const [usage, setUsage] = useState([]);

    const fetchLogs = async () => {
        try {
            const res = await api.get('/reports/stock-logs');
            setLogs(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    const fetchUsage = async () => {
        try {
            const res = await api.get('/reports/stock-usage');
            setUsage(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    useEffect(() => {
        if (view === 'logs') fetchLogs();
        else fetchUsage();
    }, [view]);

    return (
        <div className="space-y-6">
            <div className="bg-[#1e2126] p-4 rounded-2xl border border-white/5 shadow-lg flex justify-between items-center">
                <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                    <span className="bg-purple-600 p-2 rounded-lg text-lg">📊</span> Stok Raporları
                </h2>
                <div className="flex bg-[#1a1d21] p-1 rounded-lg">
                    <button onClick={() => setView('logs')} className={`px-4 py-2 rounded-md font-bold transition-all ${view === 'logs' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'}`}>Hareket Logları</button>
                    <button onClick={() => setView('usage')} className={`px-4 py-2 rounded-md font-bold transition-all ${view === 'usage' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'}`}>Kullanım Özeti</button>
                </div>
            </div>

            <div className="bg-[#1e2126] rounded-2xl border border-white/5 overflow-hidden shadow-xl">
                {view === 'logs' ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-[#252830] text-gray-400 text-sm uppercase">
                                <tr>
                                    <th className="p-4">Tarih</th>
                                    <th className="p-4">Malzeme</th>
                                    <th className="p-4">Miktar</th>
                                    <th className="p-4">İşlem</th>
                                    <th className="p-4">Açıklama</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {logs.map(log => (
                                    <tr key={log.id} className="hover:bg-white/5 transition-colors">
                                        <td className="p-4 text-gray-300 font-mono text-sm">{new Date(log.created_at).toLocaleString('tr-TR')}</td>
                                        <td className="p-4 text-white font-bold">{log.ingredient_name}</td>
                                        <td className={`p-4 font-bold ${log.change_amount > 0 ? 'text-green-500' : 'text-red-500'}`}>
                                            {log.change_amount > 0 ? '+' : ''}{log.change_amount} {log.unit}
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-2 py-1 rounded text-xs font-bold uppercase 
                                                ${log.process_type === 'entry' ? 'bg-green-500/20 text-green-500' :
                                                    log.process_type === 'exit' ? 'bg-red-500/20 text-red-500' :
                                                        log.process_type === 'waste' ? 'bg-orange-500/20 text-orange-500' : 'bg-gray-500/20 text-gray-400'}`}>
                                                {log.process_type === 'entry' ? 'Giriş' : log.process_type === 'exit' ? 'Çıkış' : log.process_type === 'waste' ? 'Zayi' : log.process_type}
                                            </span>
                                        </td>
                                        <td className="p-4 text-gray-400 italic text-sm">{log.description}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {logs.length === 0 && <div className="p-10 text-center text-gray-500">Kayıt bulunamadı</div>}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-[#252830] text-gray-400 text-sm uppercase">
                                <tr>
                                    <th className="p-4">Malzeme</th>
                                    <th className="p-4">Toplam Tüketim</th>
                                    <th className="p-4">İşlem Sayısı</th>
                                    <th className="p-4">Durum</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {usage.map((item, idx) => (
                                    <tr key={idx} className="hover:bg-white/5 transition-colors">
                                        <td className="p-4 text-white font-bold">{item.name}</td>
                                        <td className="p-4 text-orange-500 font-bold text-lg">{item.total_used} <span className="text-sm text-gray-500">{item.unit}</span></td>
                                        <td className="p-4 text-gray-400">{item.transaction_count} Kez</td>
                                        <td className="p-4">
                                            <div className="w-32 bg-gray-700 h-2 rounded-full overflow-hidden">
                                                <div className="bg-orange-500 h-full" style={{ width: '50%' }}></div>
                                                {/* Gerçek oran için max değere oranlamak gerek, şimdilik statik görsel */}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {usage.length === 0 && <div className="p-10 text-center text-gray-500">Veri yok</div>}
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminStockReports;
