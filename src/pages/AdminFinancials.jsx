import React, { useState, useEffect } from 'react';
import api from '../api';

const AdminFinancials = ({ initialFilter = 'all' }) => {
    const [period, setPeriod] = useState('bugun'); // bugun (day), bu_ay (month), bu_yil (year)
    const [selectedDate, setSelectedDate] = useState(null); // specific date string (YYYY-MM-DD, YYYY-MM, YYYY)
    const [data, setData] = useState({ summary: { total_sales: 0, total_orders: 0 }, top_products: [], all_orders: [] });
    const [loading, setLoading] = useState(false);
    const [filter, setFilter] = useState(initialFilter); // all, cash, credit_card, cari, cancelled

    // Reset filter if initialFilter prop changes (e.g. navigation)
    useEffect(() => {
        setFilter(initialFilter);
    }, [initialFilter]);

    const fetchData = async () => {
        setLoading(true);
        try {
            let apiPeriod = 'day';
            if (period === 'bu_ay') apiPeriod = 'month';
            if (period === 'bu_yil') apiPeriod = 'year';

            let url = `/reports/daily?period=${apiPeriod}`;
            if (selectedDate) url += `&date=${selectedDate}`;

            const res = await api.get(url);
            setData({
                summary: res.data.summary || {},
                top_products: res.data.top_products || [],
                all_orders: res.data.all_orders || [],
                peak_hour: res.data.peak_hour,
                peak_day: res.data.peak_day
            });
        } catch (error) {
            console.error("Rapor hatası:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setSelectedDate(null);
        fetchData();
    }, [period]);

    useEffect(() => {
        fetchData();
    }, [selectedDate]);

    const handlePrint = async (orderId) => {
        try {
            await api.post(`/orders/${orderId}/print`);
            // alert('Yazdırma işlemi başlatıldı.'); // Removed native alert
        } catch (error) {
            console.error('Yazdırma hatası:', error);
            alert('Yazdırma başarısız oldu.');
        }
    };

    const handleCancel = async (orderId) => {
        if (!window.confirm('Bu siparişi iptal etmek istediğinize emin misiniz? Bütün stoklar geri iade edilecek.')) return;
        try {
            await api.post(`/orders/${orderId}/cancel`);
            // alert('Sipariş başarıyla iptal edildi.'); // Removed native alert
            fetchData(); // Refresh the list
        } catch (error) {
            console.error('İptal hatası:', error);
            alert('Sipariş iptal edilemedi.');
        }
    };

    // Carousel Items Generator
    const getCarouselItems = () => {
        const items = [];
        const now = new Date();

        if (period === 'bugun') {
            // Last 14 days
            for (let i = 0; i < 14; i++) {
                const d = new Date();
                d.setDate(now.getDate() - i);
                const val = d.toISOString().split('T')[0];
                const label = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
                const yearLabel = d.getFullYear();
                items.push({ label, subLabel: yearLabel, value: val });
            }
        } else if (period === 'bu_ay') {
            // Last 12 months
            for (let i = 0; i < 12; i++) {
                const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
                const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                const label = d.toLocaleDateString('tr-TR', { month: 'long' });
                const subLabel = d.getFullYear();
                items.push({ label, subLabel, value: val });
            }
        } else if (period === 'bu_yil') {
            // Last 5 years
            for (let i = 0; i < 5; i++) {
                const val = (now.getFullYear() - i).toString();
                items.push({ label: val, subLabel: 'Yıllık', value: val });
            }
        }
        return items;
    };

    const carouselItems = getCarouselItems();

    const filteredOrders = data.all_orders.filter(order => {
        if (filter === 'cancelled') return order.status === 'cancelled';
        if (filter === 'all') return order.status !== 'cancelled';
        if (filter === 'cari') return order.status === 'cari';
        if (filter === 'cash') return order.status === 'completed' && order.payment_method === 'cash';
        if (filter === 'credit_card') return order.status === 'completed' && order.payment_method === 'credit_card';
        return true;
    });

    return (
        <div className="space-y-8">
            {/* Header ve Filtreler */}
            <div className="bg-white dark:bg-[#1e2126] p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-white/5 flex flex-col gap-6">
                <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                    <div className="flex bg-gray-100 dark:bg-[#2a2e35] p-1 rounded-xl">
                        <button
                            onClick={() => setPeriod('bugun')}
                            className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all ${period === 'bugun' ? 'bg-orange-500 text-white shadow-md' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'}`}
                        >
                            Günlük
                        </button>
                        <button
                            onClick={() => setPeriod('bu_ay')}
                            className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all ${period === 'bu_ay' ? 'bg-orange-500 text-white shadow-md' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'}`}
                        >
                            Aylık
                        </button>
                        <button
                            onClick={() => setPeriod('bu_yil')}
                            className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all ${period === 'bu_yil' ? 'bg-orange-500 text-white shadow-md' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'}`}
                        >
                            Yıllık
                        </button>
                    </div>

                    {filter !== 'all' && (
                        <button onClick={() => setFilter('all')} className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2">
                            Filtreyi Kaldır ({filter === 'cash' ? 'Nakit' : filter === 'credit_card' ? 'Kart' : filter === 'cancelled' ? 'İptal' : 'Veresiye'}) ⓧ
                        </button>
                    )}
                </div>

                {/* Tarih Seçim Carousel */}
                <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                    {carouselItems.map((item, idx) => {
                        const isActive = selectedDate === item.value || (!selectedDate && idx === 0);
                        return (
                            <button
                                key={item.value}
                                onClick={() => setSelectedDate(item.value)}
                                className={`flex-shrink-0 min-w-[100px] p-3 rounded-2xl border-2 transition-all flex flex-col items-center justify-center gap-1
                                    ${isActive
                                        ? 'bg-orange-500 border-orange-500 text-white shadow-lg shadow-orange-500/20 scale-105'
                                        : 'bg-white dark:bg-[#2a2e35] border-gray-100 dark:border-white/5 text-gray-600 dark:text-gray-400 hover:border-orange-200'}
                                `}
                            >
                                <span className={`text-[10px] uppercase font-bold opacity-75 ${isActive ? 'text-white' : 'text-orange-500'}`}>{item.subLabel}</span>
                                <span className="text-lg font-black tracking-tighter">{item.label}</span>
                                {isActive && <div className="w-1 h-1 bg-white rounded-full mt-1"></div>}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Günlük Finansal Özet Başlık */}
            <div className="bg-white dark:bg-[#1e2126] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-white/5">
                <div className="flex flex-col md:flex-row justify-between items-center mb-6">
                    <h3 className="text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                        <span className="bg-orange-100 text-orange-600 p-2 rounded-lg">📈</span>
                        Finansal Özet ({period === 'bugun' ? 'Bugün' : period === 'bu_ay' ? 'Bu Ay' : 'Bu Yıl'})
                    </h3>
                    <div className="flex gap-3 mt-4 md:mt-0">
                        <span className="bg-indigo-100 text-indigo-700 px-4 py-2 rounded-lg text-sm font-semibold">
                            📦 Toplam Sipariş: {data.summary.total_orders || 0}
                        </span>
                        <button onClick={fetchData} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold">
                            🔄 Yenile
                        </button>
                    </div>
                </div>

                {/* Büyük Kartlar */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
                    {/* Alınan Ödeme Toplamı */}
                    <div
                        onClick={() => setFilter('all')}
                        className={`p-6 rounded-3xl relative overflow-hidden shadow-lg cursor-pointer transition-all ${filter === 'all' ? 'ring-4 ring-white ring-offset-4 ring-offset-[#1e2126] scale-105' : 'opacity-80 hover:opacity-100'} bg-emerald-600 text-white shadow-emerald-600/20`}
                    >
                        <div className="relative z-10">
                            <div className="flex items-center gap-2 mb-4 opacity-90">
                                <span className="bg-white/20 p-2 rounded-full">💰</span>
                                <span className="font-semibold text-sm">TOPLAM CİRO</span>
                            </div>
                            <div className="text-4xl font-bold mb-6">
                                {data.summary.total_sales ? Number(data.summary.total_sales).toFixed(2) : '0.00'} ₺
                            </div>
                            <div className="text-xs opacity-75 mb-4 text-center border-t border-white/10 pt-4">Tüm Siparişleri Gör</div>
                        </div>
                    </div>

                    {/* Nakit Satışlar */}
                    <div
                        onClick={() => setFilter('cash')}
                        className={`p-6 rounded-3xl relative overflow-hidden shadow-lg cursor-pointer transition-all ${filter === 'cash' ? 'ring-4 ring-white ring-offset-4 ring-offset-[#1e2126] scale-105' : 'opacity-80 hover:opacity-100'} bg-green-500 text-white shadow-green-500/20`}
                    >
                        <div className="relative z-10">
                            <div className="flex items-center gap-2 mb-4 opacity-90">
                                <span className="bg-white/20 p-2 rounded-full">💵</span>
                                <span className="font-semibold text-sm">NAKİT</span>
                            </div>
                            <div className="text-4xl font-bold mb-6">
                                {data.summary.cash_sales ? Number(data.summary.cash_sales).toFixed(2) : '0.00'} ₺
                            </div>
                            <div className="text-xs opacity-75 mb-4 text-center border-t border-white/10 pt-4">Sadece Nakitleri Gör</div>
                        </div>
                    </div>

                    {/* Kredi Kartı Satışlar */}
                    <div
                        onClick={() => setFilter('credit_card')}
                        className={`p-6 rounded-3xl relative overflow-hidden shadow-lg cursor-pointer transition-all ${filter === 'credit_card' ? 'ring-4 ring-white ring-offset-4 ring-offset-[#1e2126] scale-105' : 'opacity-80 hover:opacity-100'} bg-blue-500 text-white shadow-blue-500/20`}
                    >
                        <div className="relative z-10">
                            <div className="flex items-center gap-2 mb-4 opacity-90">
                                <span className="bg-white/20 p-2 rounded-full">💳</span>
                                <span className="font-semibold text-sm">KREDİ KARTI</span>
                            </div>
                            <div className="text-4xl font-bold mb-6">
                                {data.summary.credit_card_sales ? Number(data.summary.credit_card_sales).toFixed(2) : '0.00'} ₺
                            </div>
                            <div className="text-xs opacity-75 mb-4 text-center border-t border-white/10 pt-4">Sadece Kartları Gör</div>
                        </div>
                    </div>

                    {/* Sipariş Sayısı */}
                    <div
                        onClick={() => { setFilter('all'); window.scrollTo({ top: 800, behavior: 'smooth' }); }}
                        className={`p-6 rounded-3xl relative overflow-hidden shadow-lg cursor-pointer transition-all ${filter === 'all' && data.summary.total_orders > 0 ? 'ring-4 ring-white ring-offset-4 ring-offset-[#1e2126] scale-105' : 'opacity-80 hover:opacity-100'} bg-gray-700 text-white shadow-gray-700/20`}
                    >
                        <div className="relative z-10">
                            <div className="flex items-center gap-2 mb-4 opacity-90">
                                <span className="bg-white/20 p-2 rounded-full">📦</span>
                                <span className="font-semibold text-sm">SİPARİŞ</span>
                            </div>
                            <div className="text-4xl font-bold mt-4 mb-2">
                                {data.summary.total_orders || 0}
                            </div>
                            <div className="text-xs opacity-75 text-center border-t border-white/10 pt-4">Tüm Listeyi Gör</div>
                        </div>
                    </div>

                    {/* Veresiye Satışlar */}
                    <div
                        onClick={() => { setFilter('cari'); window.scrollTo({ top: 800, behavior: 'smooth' }); }}
                        className={`p-6 rounded-3xl relative overflow-hidden shadow-lg cursor-pointer transition-all ${filter === 'cari' ? 'ring-4 ring-white ring-offset-4 ring-offset-[#1e2126] scale-105' : 'opacity-80 hover:opacity-100'} bg-yellow-600 text-white shadow-yellow-600/20`}
                    >
                        <div className="relative z-10">
                            <div className="flex items-center gap-2 mb-4 opacity-90">
                                <span className="bg-white/20 p-2 rounded-full">📒</span>
                                <span className="font-semibold text-sm">VERESİYE</span>
                            </div>
                            <div className="text-4xl font-bold mb-6">
                                {data.summary.veresiye_sales ? Number(data.summary.veresiye_sales).toFixed(2) : '0.00'} ₺
                            </div>
                            <div className="text-xs opacity-75 mb-4 text-center border-t border-white/10 pt-4">Sadece Veresiyeleri Gör</div>
                        </div>
                    </div>
                </div>

                {/* Ek İstatistikler (Peak Hour/Day) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                    <div className="bg-indigo-50 dark:bg-indigo-500/10 p-4 rounded-2xl flex items-center justify-between border border-indigo-100 dark:border-indigo-500/20">
                        <div className="flex items-center gap-3">
                            <span className="bg-indigo-500 text-white p-2 rounded-xl">🕒</span>
                            <div>
                                <div className="text-xs text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider">En Yoğun Saat</div>
                                <div className="text-xl font-bold text-indigo-900 dark:text-indigo-200">
                                    {data.peak_hour !== null ? `${data.peak_hour}:00 - ${Number(data.peak_hour) + 1}:00` : '--:--'}
                                </div>
                            </div>
                        </div>
                        <div className="text-xs bg-indigo-500 text-white px-2 py-1 rounded-full font-bold">Trend</div>
                    </div>

                    <div className="bg-purple-50 dark:bg-purple-500/10 p-4 rounded-2xl flex items-center justify-between border border-purple-100 dark:border-purple-500/20">
                        <div className="flex items-center gap-3">
                            <span className="bg-purple-500 text-white p-2 rounded-xl">📅</span>
                            <div>
                                <div className="text-xs text-purple-600 dark:text-purple-400 font-bold uppercase tracking-wider">En Yoğun Gün</div>
                                <div className="text-xl font-bold text-purple-900 dark:text-purple-200">
                                    {data.peak_day || 'Hesaplanıyor...'}
                                </div>
                            </div>
                        </div>
                        <div className="text-xs bg-purple-500 text-white px-2 py-1 rounded-full font-bold">Analiz</div>
                    </div>
                </div>
            </div>

            {/* Yeni Bölüm: Sipariş Listesi */}
            <div className="bg-white dark:bg-[#1e2126] rounded-2xl shadow-sm border border-gray-100 dark:border-white/5 overflow-hidden">
                <div className="p-6 border-b border-gray-100 dark:border-white/5 flex justify-between items-center bg-gray-50 dark:bg-[#252830]">
                    <h3 className="font-bold text-gray-800 dark:text-white flex items-center gap-2 uppercase tracking-wider text-sm">
                        <span className="bg-orange-500 text-white p-1 rounded">📋</span>
                        {filter === 'all' ? 'Tüm Siparişler' : filter === 'cash' ? 'Nakit Siparişler' : filter === 'credit_card' ? 'Kredi Kartı Siparişleri' : filter === 'cancelled' ? 'İptal Edilen Siparişler' : 'Veresiye Siparişleri'}
                    </h3>
                    <span className="text-xs text-gray-400 font-bold">{filteredOrders.length} Kayıt Bulundu</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 dark:bg-[#1a1d21] text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            <tr>
                                <th className="px-6 py-4">ID</th>
                                <th className="px-6 py-4">Müşteri</th>
                                <th className="px-6 py-4 text-center">Tarih / Saat</th>
                                <th className="px-6 py-4 text-center">Durum</th>
                                <th className="px-6 py-4 text-center">Ödeme</th>
                                <th className="px-6 py-4 text-right">Tutar</th>
                                <th className="px-6 py-4 text-center">İşlemler</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                            {filteredOrders.map(order => (
                                <tr key={order.id} className="hover:bg-gray-50 dark:hover:bg-[#2a2e35] transition-colors group">
                                    <td className="px-6 py-4 text-sm font-mono text-gray-400">#{order.id}</td>
                                    <td className="px-6 py-4">
                                        <div className="font-bold text-gray-800 dark:text-gray-200">{order.customer_name}</div>
                                    </td>
                                    <td className="px-6 py-4 text-center text-sm text-gray-500">
                                        {new Date(order.updated_at).toLocaleString('tr-TR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${order.status === 'completed' ? 'bg-green-100 text-green-700' : order.status === 'cancelled' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                            {order.status === 'completed' ? 'Ödendi' : order.status === 'cancelled' ? 'İptal Edildi' : 'Bekliyor'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        {order.status === 'completed' ? (
                                            <span className="text-sm font-medium dark:text-gray-300">
                                                {order.payment_method === 'cash' ? '💵 Nakit' : '💳 Kart'}
                                            </span>
                                        ) : order.status === 'cancelled' ? (
                                            <span className="text-sm font-medium text-red-600">❌ İptal</span>
                                        ) : (
                                            <span className="text-sm font-medium text-yellow-600">📒 Veresiye</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <span className={`font-bold ${order.status === 'cancelled' ? 'line-through text-gray-400' : 'text-gray-900 dark:text-white'}`}>{Number(order.total_amount).toFixed(2)} ₺</span>
                                    </td>
                                    <td className="px-6 py-4 text-center flex justify-center gap-2">
                                        {order.status !== 'cancelled' ? (
                                            <>
                                                <button
                                                    onClick={() => handlePrint(order.id)}
                                                    className="bg-blue-100 text-blue-600 hover:bg-blue-200 px-3 py-1 rounded-lg text-xs font-bold transition-colors"
                                                    title="Tekrar Yazdır"
                                                >
                                                    🖨️ Yazdır
                                                </button>
                                                <button
                                                    onClick={() => handleCancel(order.id)}
                                                    className="bg-red-100 text-red-600 hover:bg-red-200 px-3 py-1 rounded-lg text-xs font-bold transition-colors"
                                                    title="İptal Et"
                                                >
                                                    ❌ İptal
                                                </button>
                                            </>
                                        ) : (
                                            <span className="text-xs text-red-500 font-bold bg-red-50 dark:bg-red-900/20 px-3 py-1 rounded-lg">İptal Edildi</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {filteredOrders.length === 0 && (
                                <tr>
                                    <td colSpan="6" className="px-6 py-12 text-center text-gray-500">Bu kategoride henüz sipariş bulunmuyor.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Alt Tablolar: En Çok Satanlar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Genel Özet (Placeholder) */}
                <div className="bg-white dark:bg-[#1e2126] rounded-2xl shadow-sm border border-gray-100 dark:border-white/5 overflow-hidden">
                    <div className="p-4 bg-gray-50 dark:bg-[#2a2e35] border-b border-gray-100 dark:border-white/5 flex justify-between items-center">
                        <h4 className="font-bold flex items-center gap-2 dark:text-white"><span className="bg-purple-500 text-white p-1 rounded">📊</span> İstatistikler</h4>
                    </div>
                    <div className="p-4 h-64 flex items-center justify-center text-gray-500 dark:text-gray-400">
                        Grafikler yakında eklenecek...
                    </div>
                </div>

                {/* En Çok Satanlar */}
                <div className="bg-white dark:bg-[#1e2126] rounded-2xl shadow-sm border border-gray-100 dark:border-white/5 overflow-hidden">
                    <div className="p-4 flex justify-between items-center border-b border-gray-100 dark:border-white/5">
                        <h4 className="font-bold flex items-center gap-2 dark:text-white"><span className="bg-orange-500 text-white p-1 rounded">★</span> En Çok Satan Ürünler</h4>
                    </div>
                    <div className="p-0">
                        {data.top_products.length > 0 ? (
                            data.top_products.map((prod, idx) => (
                                <div key={idx} className="flex justify-between items-center p-4 border-b border-gray-100 dark:border-white/5 last:border-0 hover:bg-gray-50 dark:hover:bg-[#2a2e35] transition-colors">
                                    <div className="flex items-center gap-3">
                                        <span className="bg-orange-100 text-orange-600 w-8 h-8 flex items-center justify-center rounded-lg font-bold text-sm">#{idx + 1}</span>
                                        <span className="font-semibold text-gray-800 dark:text-gray-200">{prod.name}</span>
                                    </div>
                                    <div className="text-right">
                                        <div className="font-bold text-gray-800 dark:text-gray-200">{prod.quantity} Adet</div>
                                        <div className="text-xs text-gray-500">{prod.total_revenue} ₺</div>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="p-8 text-center text-gray-400">Veri yok</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminFinancials;
