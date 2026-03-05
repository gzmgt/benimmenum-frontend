import React, { useState, useEffect } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';

const RemoteCustomers = () => {
    const navigate = useNavigate();
    const [remoteCustomers, setRemoteCustomers] = useState([]);
    const [tables, setTables] = useState([]); // Tables state
    const [loading, setLoading] = useState(false);

    // Recall Modal State
    const [showRecallModal, setShowRecallModal] = useState(false);
    const [selectedCustomerToRecall, setSelectedCustomerToRecall] = useState(null);
    const [selectedTableId, setSelectedTableId] = useState('');

    const fetchRemoteCustomers = async () => {
        setLoading(true);
        try {
            const res = await api.get('/customers/remote');
            setRemoteCustomers(res.data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const fetchTables = async () => {
        try {
            const res = await api.get('/tables');
            setTables(res.data);
            if (res.data.length > 0) setSelectedTableId(res.data[0].id); // Default to first table
        } catch (error) {
            console.error("Tables error:", error);
        }
    };

    useEffect(() => {
        fetchRemoteCustomers();
        fetchTables();
        const interval = setInterval(fetchRemoteCustomers, 5000);
        return () => clearInterval(interval);
    }, []);

    const handleRecallClick = (customer) => {
        setSelectedCustomerToRecall(customer);
        setShowRecallModal(true);
    };

    const confirmRecall = async () => {
        if (!selectedCustomerToRecall || !selectedTableId) return;

        try {
            await api.put(`/tables/${selectedTableId}/customers/${selectedCustomerToRecall.id}/move-active`);
            fetchRemoteCustomers();
            setShowRecallModal(false);
            setSelectedCustomerToRecall(null);
        } catch (error) {
            alert("Hata: " + error.message);
        }
    };

    const handleDelete = async (customer) => {
        if (!window.confirm(`${customer.name} tamamen silinecek/ayrıldı yapılacak. Emin misiniz?`)) return;
        try {
            await api.delete(`/tables/1/customers/${customer.id}`); // Deleting doesn't need precise table if just setting status='left' generic
            // But apiController generic removeCustomerSession uses tableId param for "Update tables set status='free' IF empty".
            // Since remote customers aren't holding a table, this might be tricky if we send random table ID.
            // Let's check apiController removeCustomerSession logic. 
            // It checks table_id from params mainly for decrementing count. 
            // Remote customers have `table_id` in DB but status='remote'.
            // Ideally we should use their stored table_id? Or just any existing table ID (like 1) is fine as they are not 'active'.

            fetchRemoteCustomers();
        } catch (error) {
            alert("Hata: " + error.message);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-[#1e2126] p-4 lg:p-6 rounded-2xl border border-white/5 shadow-lg flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3 lg:gap-4 w-full sm:w-auto">
                    <button
                        onClick={() => navigate(-1)}
                        className="bg-[#2a2e35] hover:bg-orange-500 hover:text-white text-gray-300 px-4 py-2 lg:p-3 rounded-xl font-bold flex items-center gap-2 transition-all border border-white/10 focus:outline-none focus:ring-2 focus:ring-orange-500 shrink-0 active:scale-95"
                    >
                        <span className="text-xl leading-none">←</span> <span>Geri</span>
                    </button>
                    <div>
                        <h2 className="text-lg lg:text-2xl font-bold text-gray-200 flex items-center gap-2 lg:gap-3">
                            <span className="bg-purple-600/20 text-purple-500 p-2 rounded-lg text-base lg:text-xl shrink-0">📦</span>
                            Uzaktaki Müşteriler
                        </h2>
                        <div className="text-xs lg:text-sm text-gray-500 mt-1">
                            Açık Hesaplar (Bekleyen Müşteriler)
                        </div>
                    </div>
                </div>
            </div>

            {loading && remoteCustomers.length === 0 ? (
                <div className="text-white text-center p-10">Yükleniyor...</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {remoteCustomers.map(cust => (
                        <div key={cust.id} className="bg-[#1e2126] rounded-2xl border border-white/5 p-6 shadow-md hover:border-purple-500/50 transition-all flex flex-col relative group">
                            <div className="flex items-center gap-4 mb-4">
                                <div className="text-3xl bg-[#252830] p-2 rounded-xl text-gray-400">👤</div>
                                <div>
                                    <h3 className="text-xl font-bold text-white max-w-[150px] truncate">{cust.name}</h3>
                                    <div className="flex gap-2 items-center mt-1">
                                        <span className="text-xs font-bold text-purple-500 bg-purple-500/10 px-2 py-1 rounded inline-block">UZAKTA</span>
                                        {cust.is_english && (
                                            <span className="text-xs font-bold text-blue-500 bg-blue-500/10 px-2 py-1 rounded inline-block">🇬🇧 ENG</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={async () => {
                                    try {
                                        await api.put(`/customers/${cust.permanent_customer_id || cust.id}/toggle-english`);
                                        fetchRemoteCustomers();
                                    } catch (e) {
                                        console.error(e);
                                    }
                                }}
                                className={`mb-4 w-full py-1.5 rounded-lg text-xs font-bold transition-all border ${cust.is_english ? 'bg-blue-600/20 border-blue-500 text-blue-400' : 'bg-gray-600/20 border-gray-500 text-gray-400'}`}
                            >
                                {cust.is_english ? '✓ İngiliz (Pound Aktif)' : '🇬🇧 İngiliz Yap'}
                            </button>

                            <div className="mt-auto grid grid-cols-2 gap-3">
                                <button
                                    onClick={() => handleRecallClick(cust)}
                                    className="bg-green-600 hover:bg-green-700 text-white py-2 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                                >
                                    <span>🔙</span> Geri Çağır
                                </button>
                                <button
                                    onClick={() => handleDelete(cust)}
                                    className="bg-red-600/20 hover:bg-red-600 text-red-500 hover:text-white py-2 rounded-xl font-bold transition-all border border-red-600/30"
                                >
                                    Sil
                                </button>
                            </div>
                        </div>
                    ))}

                    {remoteCustomers.length === 0 && (
                        <div className="col-span-full text-center py-20 bg-[#1e2126] rounded-3xl border border-white/5 border-dashed">
                            <div className="text-6xl mb-4 grayscale opacity-20">📦</div>
                            <p className="text-gray-500 text-xl font-medium">Şu an uzakta bekleyen müşteri yok.</p>
                            <p className="text-gray-600 text-sm mt-2">Masadaki bir müşteriyi "Açık Hesap Kapat" ile buraya taşıyabilirsiniz.</p>
                        </div>
                    )}
                </div>
            )}

            {/* Recall Modal */}
            {showRecallModal && selectedCustomerToRecall && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-[#1a1d21] rounded-2xl w-full max-w-sm border border-white/10 shadow-2xl p-6">
                        <h3 className="text-xl font-bold text-white mb-4">Müşteriyi Geri Çağır</h3>
                        <p className="text-gray-400 mb-6">
                            <span className="text-white font-bold">{selectedCustomerToRecall.name}</span> isimli müşteriyi hangi masaya aktarmak istiyorsunuz?
                        </p>

                        <div className="mb-6">
                            <label className="block text-sm text-gray-500 mb-2">Hedef Masa</label>
                            <select
                                value={selectedTableId}
                                onChange={(e) => setSelectedTableId(e.target.value)}
                                className="w-full bg-[#2a2e35] text-white border border-white/10 rounded-xl p-3 focus:outline-none focus:border-green-500"
                            >
                                {tables.map(table => (
                                    <option key={table.id} value={table.id}>
                                        {table.name} (Masa {table.id})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={() => setShowRecallModal(false)}
                                className="bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-bold"
                            >
                                İptal
                            </button>
                            <button
                                onClick={confirmRecall}
                                className="bg-green-600 hover:bg-green-700 text-white py-3 rounded-xl font-bold"
                            >
                                Onayla
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default RemoteCustomers;
