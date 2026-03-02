import React, { useEffect, useState, useContext } from 'react';
import api from '../api';
import { SocketContext } from '../context/SocketContext';

const CariAccounts = () => {
    const [orders, setOrders] = useState([]);
    const [groupedAccounts, setGroupedAccounts] = useState({});
    const socket = useContext(SocketContext);

    // Modal State
    const [showCollectModal, setShowCollectModal] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState('');

    useEffect(() => {
        fetchCariOrders();

        if (socket) {
            socket.on('new_order', () => fetchCariOrders());
            socket.on('order_updated', () => fetchCariOrders());
        }
        return () => {
            if (socket) {
                socket.off('new_order');
                socket.off('order_updated');
            }
        }
    }, [socket]);

    const fetchCariOrders = () => {
        api.get('/orders').then(res => {
            // Sadece 'cari' statüsündeki siparişleri filtrele
            const cariOrders = res.data.filter(t => t.status === 'cari');
            setOrders(cariOrders);

            // Group by Customer Name
            const groups = {};
            cariOrders.forEach(order => {
                const name = order.customer_name || 'Bilinmeyen Müşteri';
                if (!groups[name]) {
                    groups[name] = {
                        name,
                        totalDebt: 0,
                        orders: [],
                        lastDate: order.created_at
                    };
                }
                groups[name].orders.push(order);
                groups[name].totalDebt += parseFloat(order.total_amount); // Parse float to ensure number and remove leading zeros
                if (new Date(order.created_at) > new Date(groups[name].lastDate)) {
                    groups[name].lastDate = order.created_at;
                }
            });
            setGroupedAccounts(groups);
        });
    };

    const handleCollectClick = (order, customerName) => {
        setSelectedOrder(order);
        setSelectedCustomer(customerName);
        setShowCollectModal(true);
    };

    const confirmCollect = async (method) => {
        if (!selectedOrder) return;
        try {
            await api.post(`/orders/${selectedOrder.id}/collect-veresiye`, { payment_method: method });
            fetchCariOrders();
            setShowCollectModal(false);
            setSelectedOrder(null);
        } catch (error) {
            console.error(error);
            alert('Hata: ' + error.message);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-center bg-[#1e2126] p-4 rounded-xl border border-white/5 gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-white">📒 Veresiye Defteri (Müşteri Bazlı)</h2>
                    <p className="text-gray-400 text-sm">Açık hesaplar müşterilere göre listelenir.</p>
                </div>
                <div className="bg-red-500/20 border border-red-500/50 px-4 py-2 rounded-lg">
                    <span className="text-red-400 font-bold">Toplam Alacak: {orders.reduce((sum, o) => sum + parseFloat(o.total_amount), 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</span>
                </div>
            </div>

            {/* Customer Groups Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Object.values(groupedAccounts).map((group, index) => (
                    <div key={index} className="bg-[#2a2e35] rounded-xl shadow-lg border-t-4 border-yellow-600 flex flex-col relative overflow-hidden">
                        {/* Group Header */}
                        <div className="p-4 bg-[#252830] border-b border-white/5 flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-bold text-white">{group.name}</h3>
                                <div className="text-xs text-gray-400 mt-1 flex gap-2">
                                    <span>📦 {group.orders.length} Sipariş</span>
                                    <span>🕒 Son: {new Date(group.lastDate).toLocaleDateString('tr-TR')}</span>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="block text-2xl font-bold text-yellow-500">{Number(group.totalDebt).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</span>
                                <span className="text-[10px] text-gray-500 uppercase tracking-wider">TOPLAM BORÇ</span>
                            </div>
                        </div>

                        {/* Order List */}
                        <div className="p-4 space-y-3 flex-1">
                            {group.orders.map(order => (
                                <div key={order.id} className="bg-[#1e2126] rounded-lg p-3 border border-white/5 hover:border-white/10 transition-colors">
                                    <div className="flex justify-between items-start mb-2">
                                        <span className="text-xs text-gray-400 font-mono">#{order.id} &bull; {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                        <span className="text-sm font-bold text-gray-200">{order.total_amount} ₺</span>
                                    </div>
                                    <div className="space-y-1 mb-3">
                                        {order.items.map((item, idx) => (
                                            <div key={idx} className="flex justify-between text-xs text-gray-500">
                                                <span>{item.quantity}x {item.name}</span>
                                                {/* <span>{item.price * item.quantity}</span> */}
                                            </div>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => handleCollectClick(order, group.name)}
                                        className="w-full py-1.5 bg-green-600/10 hover:bg-green-600 text-green-500 hover:text-white text-xs font-bold rounded transition-all border border-green-600/20 hover:border-green-600"
                                    >
                                        Tahsil Et
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}

                {orders.length === 0 && (
                    <div className="col-span-full text-center py-20 text-gray-500 bg-[#1e2126] rounded-2xl border border-white/5">
                        <p className="text-xl">Veresiye kaydı bulunmuyor.</p>
                    </div>
                )}
            </div>

            {/* Tahsilat Modalı */}
            {showCollectModal && selectedOrder && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-[#1a1d21] rounded-2xl w-full max-w-sm border border-white/10 shadow-2xl animate-scale-in p-6">
                        <div className="text-center">
                            <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
                                💸
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">Tahsilat Yöntemi</h3>
                            <p className="text-gray-400 mb-6">
                                <span className="text-white font-bold">{selectedCustomer}</span> için <span className="text-green-500 font-bold">{selectedOrder.total_amount} ₺</span> tutarındaki borcu nasıl tahsil etmek istersiniz?
                            </p>

                            <div className="grid grid-cols-2 gap-3 mb-4">
                                <button
                                    onClick={() => confirmCollect('cash')}
                                    className="bg-green-600 hover:bg-green-700 text-white p-4 rounded-xl font-bold text-lg flex flex-col items-center gap-2 transition-transform active:scale-95"
                                >
                                    <span>💵</span> Nakit
                                </button>
                                <button
                                    onClick={() => confirmCollect('credit_card')}
                                    className="bg-blue-600 hover:bg-blue-700 text-white p-4 rounded-xl font-bold text-lg flex flex-col items-center gap-2 transition-transform active:scale-95"
                                >
                                    <span>💳</span> Kart
                                </button>
                            </div>
                            <button
                                onClick={() => setShowCollectModal(false)}
                                className="text-gray-500 hover:text-white text-sm py-2"
                            >
                                İptal
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CariAccounts;
