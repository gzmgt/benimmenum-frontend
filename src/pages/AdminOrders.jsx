import React, { useEffect, useState, useContext } from 'react';
import api from '../api';
import { SocketContext } from '../context/SocketContext';

const AdminOrders = () => {
    const [orders, setOrders] = useState([]);
    const [selectedOrderForPayment, setSelectedOrderForPayment] = useState(null);
    const [editingOrder, setEditingOrder] = useState(null); // Şu an düzenlenen sipariş (ID)
    const [editItems, setEditItems] = useState([]); // Düzenleme sırasındaki ürünler
    const [showProductAdd, setShowProductAdd] = useState(false); // Ürün ekleme listesi görünürlüğü
    const [allProducts, setAllProducts] = useState([]); // Ürün listesi
    const [notification, setNotification] = useState(null);
    const socket = useContext(SocketContext);

    useEffect(() => {
        fetchOrders();

        if (socket) {
            socket.on('new_order', () => fetchOrders());
            socket.on('order_updated', () => fetchOrders());
        }

        return () => {
            if (socket) {
                socket.off('new_order');
                socket.off('order_updated');
            }
        };
    }, [socket]);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    const fetchOrders = () => {
        // Cache busting ekleyelim
        api.get(`/orders?_t=${new Date().getTime()}`).then(res => {
            const activeOrders = res.data.filter(o => o.status !== 'completed' && o.status !== 'cari' && o.status !== 'cancelled');

            // Siparişleri müşteri adına / id'sine göre grupla
            const groupedOrdersDict = {};
            activeOrders.forEach(order => {
                // Gruplama anahtarı: Müşteri adı varsa adı, yoksa 'Hızlı Satış' + Sipariş ID (gruplamasız)
                const groupKey = (order.customer_name || order.customer_id) ? (order.customer_name || order.customer_id) : `quick_${order.id}`;

                if (!groupedOrdersDict[groupKey]) {
                    // İlk defa görüyorsak, yeni bir grup objesi oluştur
                    groupedOrdersDict[groupKey] = {
                        ...order,
                        id: order.id, // Temel ID olarak ilkinin ID'sini koru
                        order_ids: [order.id], // Birden fazla siparişi takip etmek için ID dizisi
                        items: [...(order.items || [])],
                        total_amount: parseFloat(order.total_amount || 0)
                    };
                } else {
                    // Zaten bu müşterinin siparişi varsa, üzerine ekle
                    groupedOrdersDict[groupKey].order_ids.push(order.id);
                    groupedOrdersDict[groupKey].items = [
                        ...groupedOrdersDict[groupKey].items,
                        ...(order.items || [])
                    ];
                    groupedOrdersDict[groupKey].total_amount += parseFloat(order.total_amount || 0);
                    // Virgüllü kısmı düzelt
                    groupedOrdersDict[groupKey].total_amount = parseFloat(groupedOrdersDict[groupKey].total_amount.toFixed(2));
                }
            });

            // Dictionary'i diziye çevirip state'e kaydet
            const groupedActiveOrders = Object.values(groupedOrdersDict);
            setOrders(groupedActiveOrders);
        });
    };

    const fetchProducts = () => {
        api.get('/products').then(res => setAllProducts(res.data));
    };

    useEffect(() => {
        if (showProductAdd) fetchProducts();
    }, [showProductAdd]);

    const handleVeresiyeClick = async (order) => {
        console.log("Veresiye Click Debug:", order);

        // Müşteri kontrolü: Müşteri adı veya ID'si yoksa
        const customerName = order.customer_name;
        if (!order.customer_id && !customerName) {
            showNotification(`⚠️ HATA: Bu sipariş bir müşteriye atanmamış! Cari işlem için müşteri seçiniz.`, 'error');
            return;
        }

        try {
            await api.post('/orders/mark-veresiye', { order_id: order.id });
            setSelectedOrderForPayment(null);
            fetchOrders(); // Refresh list to remove the order
            showNotification('✅ Sipariş cari kilitlendi/işlendi.');
        } catch (error) {
            console.error(error);
            showNotification('❌ Cari işlemi başarısız: ' + (error.response?.data?.error || error.message), 'error');
        }
    };

    const handlePayment = async (order, method) => {
        try {
            if (order.order_ids && order.order_ids.length > 1) {
                await api.post(`/orders/pay-bulk`, { order_ids: order.order_ids, payment_method: method });
            } else {
                await api.post(`/orders/${order.id}/pay`, { payment_method: method });
            }

            setOrders(prev => prev.filter(o => o.id !== order.id));
            setSelectedOrderForPayment(null);
            showNotification(`✅ Ödeme alındı (${method === 'cash' ? 'Nakit' : 'Kart'})`);
        } catch (error) {
            console.error(error);
            showNotification('❌ İşlem başarısız: ' + error.message, 'error');
        }
    };

    const handlePrint = async (orderId) => {
        try {
            showNotification('🖨️ Fiş yazıcıya gönderildi.', 'success');
            await api.post(`/orders/${orderId}/print`);
        } catch (error) {
            console.error(error);
            showNotification('❌ Yazıcı hatası: ' + (error.response?.data?.error || error.message), 'error');
        }
    };

    // --- Düzenleme Fonksiyonları ---
    const startEdit = (order) => {
        setEditingOrder(order.id);
        setEditItems([...order.items.map(item => ({
            ...item,
        }))]);
    };

    const handleUpdateQuantity = (idx, delta) => {
        const newItems = [...editItems];
        newItems[idx].quantity = Math.max(0, newItems[idx].quantity + delta);
        if (newItems[idx].quantity === 0) {
            newItems.splice(idx, 1);
        }
        setEditItems(newItems);
    };

    const handleItemAdd = (product) => {
        const existing = editItems.find(i => i.product_id === product.id);
        if (existing) {
            setEditItems(editItems.map(i => i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
        } else {
            setEditItems([...editItems, { product_id: product.id, name: product.name, price: product.price, quantity: 1 }]);
        }
        setShowProductAdd(false);
    };

    const saveEdit = async () => {
        const total = editItems.reduce((sum, i) => sum + (parseFloat(i.price) * i.quantity), 0);
        try {
            await api.put(`/orders/${editingOrder}`, { items: editItems, total_amount: total });
            setEditingOrder(null);
            fetchOrders();
            showNotification('✅ Sipariş güncellendi.');
        } catch (error) {
            showNotification('❌ Güncelleme hatası: ' + error.message, 'error');
        }
    };


    return (
        <div className="space-y-6 relative relative z-0">
            {notification && (
                <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl z-50 text-white font-bold animate-bounce ${notification.type === 'error' ? 'bg-red-600' : 'bg-green-600'}`}>
                    {notification.message}
                </div>
            )}
            <h2 className="text-3xl font-bold text-gray-200">Gelen Siparişler (Mutfak & Kasa)</h2>
            <p className="text-gray-400">Bekleyen ve aktif masa siparişleri burada listelenir.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {orders.map(order => (
                    <div key={order.id} className="bg-[#2a2e35] rounded-xl shadow-lg border-l-4 border-orange-500 p-6 flex flex-col relative overflow-hidden">
                        <div className="flex justify-between items-start mb-4">
                            <div>
                                <span className="text-xs text-orange-400 font-bold uppercase tracking-wider block mb-1">
                                    {order.customer_name || '⚡ Hızlı Satış'}
                                </span>
                                <h3 className="text-xl font-bold text-gray-100 mt-1">
                                    {/* Sipariş No: {order.id} */}
                                    #{order.id}
                                    <span className="text-sm font-normal text-gray-400 ml-2">
                                        {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </h3>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold uppercase ${order.status === 'pending' ? 'bg-yellow-500/20 text-yellow-500' : 'bg-green-500/20 text-green-500'}`}>
                                {order.status === 'pending' ? 'Hazırlanıyor' : order.status}
                            </span>
                        </div>

                        <div className="flex-1 space-y-2 mb-6 border-t border-white/5 pt-4">
                            {editingOrder === order.id ? (
                                <>
                                    {editItems.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-center text-gray-200 bg-white/5 p-2 rounded-lg mb-1">
                                            <div className="flex flex-col">
                                                <span className="font-bold">{item.name}</span>
                                                <span className="text-xs text-gray-400">{item.price} ₺</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button onClick={() => handleUpdateQuantity(idx, -1)} className="w-8 h-8 rounded bg-gray-700 hover:bg-red-500/20 flex items-center justify-center">-</button>
                                                <span className="font-bold w-6 text-center">{item.quantity}</span>
                                                <button onClick={() => handleUpdateQuantity(idx, 1)} className="w-8 h-8 rounded bg-gray-700 hover:bg-green-500/20 flex items-center justify-center">+</button>
                                            </div>
                                        </div>
                                    ))}
                                    <button
                                        onClick={() => setShowProductAdd(true)}
                                        className="w-full py-2 border-2 border-dashed border-gray-600 rounded-lg text-gray-400 hover:text-white hover:border-gray-400 transition-all text-sm font-bold"
                                    >
                                        + Ürün Ekle
                                    </button>
                                </>
                            ) : (
                                order.items && order.items.length > 0 ? (
                                    order.items.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-center text-base text-gray-300 border-b border-white/5 pb-2 mb-2 last:border-0">
                                            <div className="flex gap-3 items-center w-full">
                                                {/* Thumbnail Image */}
                                                <div className="w-10 h-10 rounded-full bg-[#1e2126] flex-shrink-0 flex items-center justify-center overflow-hidden border border-white/10">
                                                    {item.image_url ? (
                                                        <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                                                    ) : (
                                                        <span className="text-xl leading-none">🍔</span>
                                                    )}
                                                </div>

                                                {/* Ad, Adet, Fiyat Detayı */}
                                                <div className='flex flex-col flex-1'>
                                                    <span className="font-medium">{item.quantity}x {item.name}</span>
                                                    {item.note && <span className="text-xs text-orange-400 italic">📝 {item.note}</span>}
                                                </div>

                                                <span className="text-gray-500 font-bold ml-auto whitespace-nowrap">{(parseFloat(item.price) * item.quantity).toFixed(2)} ₺</span>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-gray-500 italic text-sm">Ürün detayı yok</p>
                                )
                            )}
                        </div>

                        <div className="mt-auto pt-4 border-t border-white/5">
                            <div className="flex justify-between items-center mb-4">
                                <span className="text-gray-400 text-sm">Toplam Tutar</span>
                                <span className="text-2xl font-bold text-white">
                                    {editingOrder === order.id
                                        ? editItems.reduce((sum, i) => sum + (parseFloat(i.price) * i.quantity), 0).toFixed(2)
                                        : order.total_amount
                                    } ₺
                                </span>
                            </div>

                            {editingOrder === order.id ? (
                                <div className="grid grid-cols-2 gap-2 anim-fade-in">
                                    <button
                                        onClick={() => setEditingOrder(null)}
                                        className="bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 rounded-lg"
                                    >
                                        İptal
                                    </button>
                                    <button
                                        onClick={saveEdit}
                                        className="bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-lg"
                                    >
                                        💾 Kaydet
                                    </button>
                                </div>
                            ) : selectedOrderForPayment === order.id ? (
                                <div className="grid grid-cols-2 gap-3 anim-fade-in">
                                    <button
                                        onClick={() => handlePayment(order, 'cash')}
                                        className="bg-green-600 hover:bg-green-700 text-white font-bold p-4 rounded-xl transition-all flex flex-col items-center justify-center text-lg shadow-md active:scale-95 gap-2"
                                    >
                                        <span className="text-3xl">💵</span> NAKİT
                                    </button>
                                    <button
                                        onClick={() => handlePayment(order, 'credit_card')}
                                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold p-4 rounded-xl transition-all flex flex-col items-center justify-center text-lg shadow-md active:scale-95 gap-2"
                                    >
                                        <span className="text-3xl">💳</span> KART
                                    </button>
                                    <button
                                        onClick={() => handleVeresiyeClick(order)}
                                        className="col-span-2 bg-yellow-600 hover:bg-yellow-700 text-white font-bold p-4 rounded-xl transition-all flex items-center justify-center gap-3 text-lg shadow-md active:scale-95"
                                    >
                                        <span className="text-2xl">📒</span> CARİYE EKLE
                                    </button>
                                    <button
                                        onClick={() => setSelectedOrderForPayment(null)}
                                        className="col-span-full text-gray-400 text-xs py-1 hover:text-white"
                                    >
                                        İptal
                                    </button>
                                </div>
                            ) : (
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handlePrint(order.id)}
                                        className="bg-gray-700 hover:bg-gray-600 text-white font-bold p-3 rounded-lg shadow-lg border border-white/10 transition-all flex items-center justify-center active:scale-95"
                                        title="Yazdır"
                                    >
                                        <span>🖨️</span>
                                    </button>
                                    <button
                                        onClick={() => startEdit(order)}
                                        className="bg-orange-600/20 hover:bg-orange-600/40 text-orange-500 font-bold p-3 rounded-lg shadow-lg border border-orange-500/20 transition-all flex items-center justify-center active:scale-95"
                                        title="Düzenle"
                                    >
                                        <span>✏️</span>
                                    </button>
                                    <button
                                        onClick={() => setSelectedOrderForPayment(order.id)}
                                        className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-3 rounded-lg shadow-lg shadow-green-600/20 transition-all flex items-center justify-center gap-2 active:scale-95"
                                    >
                                        <span>💳</span> Ödeme Al
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                ))
                }

                {/* Ürün Ekleme Modalı/Overlay */}
                {showProductAdd && (
                    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                        <div className="bg-[#1a1d21] border border-white/10 rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
                            <div className="p-4 border-b border-white/5 flex justify-between items-center bg-[#252830]">
                                <h3 className="text-xl font-bold text-white">Ürün Ekle</h3>
                                <button onClick={() => setShowProductAdd(false)} className="text-gray-400 hover:text-white text-2xl">&times;</button>
                            </div>
                            <div className="p-4 overflow-y-auto space-y-1">
                                {allProducts.map(p => (
                                    <button
                                        key={p.id}
                                        onClick={() => handleItemAdd(p)}
                                        className="w-full text-left p-4 hover:bg-white/5 rounded-xl flex justify-between items-center group transition-colors border border-transparent hover:border-white/5"
                                    >
                                        <div>
                                            <div className="font-bold text-white group-hover:text-orange-400 transition-colors">{p.name}</div>
                                            <div className="text-xs text-gray-500">Birim: {p.price} ₺</div>
                                        </div>
                                        <div className="bg-orange-600 text-white text-xs px-3 py-1 rounded-lg font-bold opacity-0 group-hover:opacity-100 transition-opacity">EKLE</div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {
                    orders.length === 0 && (
                        <div className="col-span-full text-center py-20 text-gray-500 bg-[#1e2126] rounded-2xl border border-white/5">
                            <p className="text-xl">Aktif sipariş bulunmuyor.</p>
                            <p className="text-sm mt-2">Masalardan sipariş girildiğinde buraya düşecektir.</p>
                        </div>
                    )
                }
            </div >
        </div >
    );
};
export default AdminOrders;
