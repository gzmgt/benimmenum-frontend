import React, { useEffect, useState, useContext } from 'react';
import api from '../api';
import { SocketContext } from '../context/SocketContext';

const CariAccounts = () => {
    const [orders, setOrders] = useState([]);
    const [groupedAccounts, setGroupedAccounts] = useState({});
    const socket = useContext(SocketContext);

    // Categories and Products for Quick Order
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [activeCategory, setActiveCategory] = useState(null);
    const [detailCart, setDetailCart] = useState([]);
    const [showCustomItemModal, setShowCustomItemModal] = useState(false);
    const [customItem, setCustomItem] = useState({ name: '', price: '' });
    const [notification, setNotification] = useState(null);

    // Detail View State
    const [viewMode, setViewMode] = useState('list'); // 'list' or 'detail'
    const [selectedAccount, setSelectedAccount] = useState(null);

    // Modal State
    const [showCollectModal, setShowCollectModal] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState('');

    const [expandedGroups, setExpandedGroups] = useState({});

    const toggleGroup = (groupName) => {
        setExpandedGroups(prev => ({ ...prev, [groupName]: !prev[groupName] }));
    };

    useEffect(() => {
        fetchCariOrders();
        fetchMenu();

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
                        customerId: order.customer_id,
                        totalDebt: 0,
                        orders: [],
                        lastDate: order.created_at
                    };
                }
                groups[name].orders.push(order);
                groups[name].totalDebt += parseFloat(order.total_amount);
                if (new Date(order.created_at) > new Date(groups[name].lastDate)) {
                    groups[name].lastDate = order.created_at;
                }
            });
            setGroupedAccounts(groups);

            // If we are in detail mode, update the selected account from the fresh data
            if (viewMode === 'detail' && selectedAccount) {
                const fresh = groups[selectedAccount.name];
                if (fresh) setSelectedAccount(fresh);
            }
        });
    };

    const fetchMenu = async () => {
        try {
            const [catRes, prodRes] = await Promise.all([
                api.get('/categories'),
                api.get('/products')
            ]);
            setCategories([{ id: null, name: 'Tüm Ürünler' }, ...catRes.data]);
            setProducts(prodRes.data);
        } catch (err) {
            console.error(err);
        }
    };

    const addToDetailCart = (product) => {
        setDetailCart(prev => {
            const existingIndex = prev.findIndex(item => item.product_id === product.id && !item.note);
            if (existingIndex !== -1) {
                const newCart = [...prev];
                newCart[existingIndex].quantity += 1;
                return newCart;
            }
            return [...prev, {
                product_id: product.id,
                name: product.name,
                price: product.price,
                quantity: 1
            }];
        });
    };

    const handleSaveDetailOrder = async () => {
        if (detailCart.length === 0) return alert('Sepet boş!');
        const total = detailCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

        try {
            const res = await api.post('/orders', {
                items: detailCart.map(item => ({
                    product_id: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? null : item.product_id,
                    custom_name: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? item.name : null,
                    name: item.name,
                    price: item.price,
                    quantity: item.quantity
                })),
                total_amount: total,
                customer_id: selectedAccount.customerId,
                status: 'cari',
                payment_method: 'cariye_yolla'
            });

            // Yazdırma (Native)
            if (window.Capacitor && window.Capacitor.isNativePlatform()) {
                const adminSettings = localStorage.getItem('adminSettings');
                if (adminSettings) {
                    const settings = JSON.parse(adminSettings);
                    if (settings.printerIp) {
                        const { printNativeTCP } = await import('../utils/nativePrinter');
                        printNativeTCP(settings.printerIp, {
                            table_name: selectedAccount.name,
                            order_id: res.data.orderId,
                            items: detailCart,
                            total_amount: total,
                            payment_method: 'Cari Hesap'
                        }).catch(e => console.error(e));
                    }
                }
            }

            setDetailCart([]);
            fetchCariOrders();
            setNotification({ message: 'Sipariş cariye eklendi!', type: 'success' });
            setTimeout(() => setNotification(null), 3000);
        } catch (error) {
            console.error(error);
            alert('Hata: ' + error.message);
        }
    };

    const handleCollectClick = (group) => {
        setSelectedOrder(group);
        setSelectedCustomer(group.name);
        setShowCollectModal(true);
    };

    const confirmCollect = async (method) => {
        if (!selectedOrder) return;
        try {
            // Bulk payment
            const orderIds = selectedOrder.orders.map(o => o.id);
            await api.post(`/orders/pay-bulk`, { order_ids: orderIds, payment_method: method });
            fetchCariOrders();
            setShowCollectModal(false);
            setSelectedOrder(null);
        } catch (error) {
            console.error(error);
            alert('Hata: ' + error.message);
        }
    };

    const updateOrderItemQuantity = async (order, productId, delta) => {
        const itemIndex = order.items.findIndex(i => i.product_id === productId);
        if (itemIndex === -1) return;

        let newItems = [...order.items];
        newItems[itemIndex].quantity += delta;

        if (newItems[itemIndex].quantity <= 0) {
            newItems = newItems.filter((_, i) => i !== itemIndex);
        }

        if (newItems.length === 0) {
            if (window.confirm("Bu ürün silindiğinde sipariş tamamen boş kalacak. Siparişi iptal etmek ister misiniz?")) {
                try {
                    await api.post(`/orders/${order.id}/cancel`);
                    fetchCariOrders();
                } catch (error) {
                    alert("Adisyon iptal edilemedi: " + error.message);
                }
            }
            return;
        }

        const newTotal = newItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);
        try {
            await api.put(`/orders/${order.id}`, { items: newItems, total_amount: newTotal });
            fetchCariOrders();
        } catch (error) {
            alert("Adisyon güncellenemedi: " + error.message);
        }
    };

    const removeOrderItem = async (order, productId) => {
        const item = order.items.find(i => i.product_id === productId);
        if (item) {
            updateOrderItemQuantity(order, productId, -item.quantity);
        }
    };

    const printCariGroup = async (group) => {
        if (window.Capacitor && window.Capacitor.isNativePlatform()) {
            const adminSettings = localStorage.getItem('adminSettings');
            if (adminSettings) {
                const settings = JSON.parse(adminSettings);
                if (settings.printerIp && settings.printerIp.trim() !== '') {
                    try {
                        const { printNativeTCP } = await import('../utils/nativePrinter');
                        const consolidatedItems = Object.values(
                            group.orders.flatMap(o => o.items).reduce((acc, item) => {
                                if (!acc[item.name]) { acc[item.name] = { ...item, quantity: 0, price: item.price }; }
                                acc[item.name].quantity += item.quantity;
                                return acc;
                            }, {})
                        );

                        const printData = {
                            table_name: group.name + " (CARİ HESAP)",
                            order_id: group.orders.map(o => o.id).join(', '),
                            items: consolidatedItems,
                            total_amount: group.totalDebt,
                            payment_method: "Bekleyen Borç Özeti",
                            is_cari_summary: true
                        };
                        printNativeTCP(settings.printerIp, printData).catch(e => console.error(e));
                    } catch (e) {
                        console.error("Yazıcı hatası:", e);
                    }
                } else {
                    alert("Lütfen ayarlardan bir yazıcı IP adresi belirleyin.");
                }
            }
        } else {
            console.log("Yazdırma (Tarayıcı Simülasyonu Müşteri Özeti):", group.name);
            alert("Yazdırma sadece tablet/mobil modda çalışır.");
        }
    };

    if (viewMode === 'detail' && selectedAccount) {
        const filteredProducts = activeCategory
            ? products.filter(p => p.category_id === activeCategory)
            : products;

        return (
            <div className="flex flex-col h-[calc(100vh-6rem)] -mt-4">
                {notification && (
                    <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl z-[100] text-white font-bold animate-bounce ${notification.type === 'error' ? 'bg-red-600' : 'bg-green-600'}`}>
                        {notification.message}
                    </div>
                )}

                {/* Back & Header */}
                <div className="flex justify-between items-center bg-[#1e2126] p-4 rounded-xl border border-white/5 mb-4 shrink-0 transition-colors">
                    <button onClick={() => setViewMode('list')} className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 transition-transform active:scale-95">
                        <span className="text-xl">⬅</span> Geri Dön
                    </button>
                    <div className="text-right">
                        <h2 className="text-xl font-bold text-white">{selectedAccount.name}</h2>
                        <span className="text-sm text-yellow-500 font-bold">Toplam Borç: {selectedAccount.totalDebt.toLocaleString('tr-TR')} ₺</span>
                    </div>
                </div>

                <div className="flex flex-row flex-1 gap-4 overflow-hidden">
                    {/* 1. KATEGORİLER (15%) */}
                    <div className="w-[15%] flex flex-col bg-[#1e2126] rounded-xl overflow-hidden border border-white/5">
                        <div className="p-3 border-b border-white/5 bg-[#252830]">
                            <h3 className="text-gray-400 text-xs font-bold uppercase text-center">Kategoriler</h3>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 space-y-2 scrollbar-thin">
                            {categories.map(cat => (
                                <button
                                    key={cat.id || 'all'}
                                    onClick={() => setActiveCategory(cat.id)}
                                    className={`w-full px-2 py-4 rounded-xl text-center transition-colors font-bold text-sm ${activeCategory === cat.id ? 'bg-orange-500 text-white shadow-lg' : 'bg-[#2a2e35] text-gray-300 hover:bg-[#32363e]'}`}
                                >
                                    {cat.name}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 2. ÜRÜNLER (55%) */}
                    <div className="w-[55%] flex flex-col bg-[#1e2126] rounded-xl overflow-hidden border border-white/5">
                        <div className="p-4 border-b border-white/5 bg-[#252830] flex justify-between items-center">
                            <h3 className="text-gray-400 text-sm font-bold uppercase">
                                {activeCategory === null ? 'Tüm Ürünler' : categories.find(c => c.id === activeCategory)?.name || 'Ürünler'}
                            </h3>
                            <span className="text-xs text-gray-400 px-3 py-1 bg-white/5 rounded-full">{filteredProducts.length} Ürün</span>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 content-start">
                            {filteredProducts.map(prod => (
                                <div
                                    key={prod.id}
                                    onClick={() => addToDetailCart(prod)}
                                    className="bg-[#2a2e35] rounded-xl cursor-pointer hover:bg-[#32363e] active:scale-95 transition-all border border-transparent hover:border-orange-500/50 flex flex-col h-32 border border-white/5 shadow-md overflow-hidden"
                                >
                                    <div className="h-16 w-full bg-[#1e2126] flex items-center justify-center overflow-hidden border-b border-white/5">
                                        {prod.image_url ? (
                                            <img src={prod.image_url} alt={prod.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <span className="text-2xl">🍔</span>
                                        )}
                                    </div>
                                    <div className="p-2 text-center flex-1 flex flex-col justify-center">
                                        <div className="font-bold text-gray-200 text-xs line-clamp-2">{prod.name}</div>
                                        <div className="text-orange-400 font-bold text-xs mt-1">{prod.price} ₺</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* 3. SEPET VE HESAP (30%) */}
                    <div className="w-[30%] flex flex-col gap-4">
                        {/* Yeni Sipariş Sepeti */}
                        <div className="flex-[0.6] bg-[#2a2e35] rounded-xl border-l-[4px] border-orange-500 flex flex-col shadow-xl overflow-hidden min-h-0">
                            <div className="p-3 border-b border-white/5 bg-[#252830] flex justify-between items-center">
                                <h2 className="text-sm font-bold text-white uppercase tracking-wider">🛒 Yeni Sipariş</h2>
                                <button onClick={() => setShowCustomItemModal(true)} className="bg-purple-600 hover:bg-purple-700 text-white text-[10px] px-2 py-1 rounded font-bold transition-all active:scale-95">
                                    + Özel Ürün
                                </button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-2 space-y-2 scrollbar-thin">
                                {detailCart.map((item, index) => (
                                    <div key={index} className="flex flex-col bg-[#1e2126] p-2 rounded-lg border border-white/5 shadow-md">
                                        <div className="flex justify-between items-start">
                                            <div className="text-white text-[11px] font-medium flex-1 pr-1">{item.name}</div>
                                            <div className="text-orange-400 font-bold text-[11px]">{item.price} ₺</div>
                                        </div>
                                        <div className="flex items-center justify-between mt-2 pt-1 border-t border-white/5">
                                            <div className="flex items-center gap-1 bg-[#252830] rounded p-0.5 scale-90">
                                                <button onClick={() => setDetailCart(prev => prev.map((it, i) => i === index ? { ...it, quantity: it.quantity - 1 } : it).filter(it => it.quantity > 0))} className="w-6 h-6 rounded bg-[#2a2e35] text-white flex items-center justify-center font-bold">-</button>
                                                <span className="text-white font-bold w-4 text-center text-xs">{item.quantity}</span>
                                                <button onClick={() => setDetailCart(prev => prev.map((it, i) => i === index ? { ...it, quantity: it.quantity + 1 } : it))} className="w-6 h-6 rounded bg-[#2a2e35] text-white flex items-center justify-center font-bold">+</button>
                                            </div>
                                            <button onClick={() => setDetailCart(prev => prev.filter((_, i) => i !== index))} className="text-red-500 text-sm p-1">🗑️</button>
                                        </div>
                                    </div>
                                ))}
                                {detailCart.length === 0 && <div className="h-full flex items-center justify-center text-gray-500 text-xs italic">Sepet Boş</div>}
                            </div>
                            <div className="p-3 bg-[#252830] border-t border-white/5">
                                <div className="flex justify-between items-center mb-3">
                                    <span className="text-gray-400 text-xs">Toplam:</span>
                                    <span className="text-orange-400 font-bold">{detailCart.reduce((sum, item) => sum + (item.price * item.quantity), 0).toFixed(2)} ₺</span>
                                </div>
                                <button
                                    onClick={handleSaveDetailOrder}
                                    className="w-full bg-orange-600 hover:bg-orange-700 text-white py-3 rounded-xl font-bold transition-all active:scale-95 shadow-lg shadow-orange-600/20"
                                >
                                    HESABA YAZ
                                </button>
                            </div>
                        </div>

                        {/* Geçmiş Cari Adisyonlar */}
                        <div className="flex-[0.4] bg-[#1e2126] rounded-xl border border-white/5 flex flex-col overflow-hidden min-h-0">
                            <div className="p-3 border-b border-white/5 bg-[#252830] flex justify-between items-center">
                                <h2 className="text-sm font-bold text-gray-400 uppercase tracking-widest">📋 Hesap Detayı</h2>
                                <button onClick={() => printCariGroup(selectedAccount)} className="text-gray-400 hover:text-white transition-colors" title="Açık Hesabı Yazdır">🖨️</button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-2 scrollbar-thin space-y-2">
                                {selectedAccount.orders.map(order => (
                                    <div key={order.id} className="bg-[#252830] p-2 rounded-lg border border-white/5">
                                        <div className="flex justify-between text-[10px] text-gray-500 mb-1 border-b border-white/5 pb-1">
                                            <span>#{order.id}</span>
                                            <span>{new Date(order.created_at).toLocaleDateString('tr-TR')}</span>
                                        </div>
                                        <div className="space-y-1">
                                            {order.items.map((it, idx) => (
                                                <div key={idx} className="flex justify-between text-[11px] text-gray-400">
                                                    <span>{it.quantity}x {it.name}</span>
                                                    <span>{(it.price * it.quantity).toFixed(2)} ₺</span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="text-right mt-1 font-bold text-yellow-500 text-xs">
                                            {Number(order.total_amount).toFixed(2)} ₺
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="p-3 bg-[#252830] flex gap-2">
                                <button
                                    onClick={() => handleCollectClick(selectedAccount)}
                                    className="flex-1 bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg font-bold text-xs shadow-lg active:scale-95"
                                >
                                    BORCU TAHSİL ET
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ÖZEL ÜRÜN MODAL */}
                {showCustomItemModal && (
                    <div className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-4">
                        <div className="bg-[#252830] w-full max-w-sm rounded-3xl border border-white/10 shadow-2xl p-6">
                            <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">⭐ Özel Ürün Ekle</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-gray-400 text-sm mb-1">Ürün Adı</label>
                                    <input type="text" className="w-full bg-[#1a1d21] text-white p-3 rounded-xl border border-white/10 outline-none" placeholder="Örn: Açık Çay" value={customItem.name} onChange={e => setCustomItem(prev => ({ ...prev, name: e.target.value }))} autoFocus />
                                </div>
                                <div>
                                    <label className="block text-gray-400 text-sm mb-1">Fiyat (TL)</label>
                                    <input type="number" className="w-full bg-[#1a1d21] text-white p-3 rounded-xl border border-white/10 outline-none" placeholder="Örn: 25" value={customItem.price} onChange={e => setCustomItem(prev => ({ ...prev, price: e.target.value }))} />
                                </div>
                            </div>
                            <div className="flex gap-3 mt-6">
                                <button onClick={() => setShowCustomItemModal(false)} className="flex-1 py-3 bg-gray-700 rounded-xl text-white font-bold">İptal</button>
                                <button onClick={() => {
                                    if (!customItem.name || !customItem.price) return alert("Lütfen isim ve fiyat girin");
                                    setDetailCart(prev => [...prev, {
                                        product_id: 'custom_' + Date.now(),
                                        name: customItem.name,
                                        price: parseFloat(customItem.price),
                                        quantity: 1
                                    }]);
                                    setShowCustomItemModal(false);
                                    setCustomItem({ name: '', price: '' });
                                }} className="flex-1 py-3 bg-purple-600 rounded-xl text-white font-bold">Ekle</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-center bg-[#1e2126] p-4 rounded-xl border border-white/5 gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-white">📒 Cari Hesaplar (Müşteri Bazlı)</h2>
                    <p className="text-gray-400 text-sm">Açık hesaplar müşterilere göre listelenir.</p>
                </div>
                <div className="bg-red-500/20 border border-red-500/50 px-4 py-2 rounded-lg">
                    <span className="text-red-400 font-bold">Toplam Alacak: {orders.reduce((sum, o) => sum + parseFloat(o.total_amount), 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</span>
                </div>
            </div>

            {/* Customer Groups Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Object.values(groupedAccounts).map((group, index) => (
                    <div key={index} className="bg-[#2a2e35] rounded-xl shadow-lg border-t-4 border-yellow-600 flex flex-col relative overflow-hidden group/card hover:border-yellow-500 transition-all cursor-pointer"
                        onClick={() => {
                            setSelectedAccount(group);
                            setViewMode('detail');
                        }}
                    >
                        {/* Group Header */}
                        <div className="p-4 bg-[#252830] border-b border-white/5 flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-bold text-white group-hover/card:text-yellow-400 transition-colors">{group.name}</h3>
                                <div className="text-xs text-gray-400 mt-1 flex gap-2">
                                    <span>📦 {group.orders.length} Sipariş</span>
                                    <span>🕒 Son: {new Date(group.lastDate).toLocaleDateString('tr-TR')}</span>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="text-2xl font-bold text-yellow-500">{Number(group.totalDebt).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</span>
                            </div>
                        </div>

                        <div className="p-4 bg-yellow-600/5 text-yellow-500/70 text-xs font-bold text-center uppercase tracking-widest group-hover/card:bg-yellow-600 group-hover/card:text-white transition-all">
                            Detayları Gör ve Sipariş Ekle ➔
                        </div>

                        {/* Summary View (Minimal) */}
                        <div className="p-4 flex flex-col flex-1 bg-[#1e2126]">
                            <div className="space-y-1 mb-2">
                                {Object.values(
                                    group.orders.flatMap(o => o.items).reduce((acc, item) => {
                                        if (!acc[item.name]) { acc[item.name] = { ...item, quantity: 0 }; }
                                        acc[item.name].quantity += item.quantity;
                                        return acc;
                                    }, {})
                                ).slice(0, 3).map((item, idx) => (
                                    <div key={idx} className="flex justify-between text-xs text-gray-500 truncate">
                                        <span>{item.quantity}x {item.name}</span>
                                    </div>
                                ))}
                                {group.orders.flatMap(o => o.items).length > 3 && (
                                    <div className="text-[10px] text-gray-600">... ve daha fazlası</div>
                                )}
                            </div>
                        </div>
                    </div>
                ))}

                {orders.length === 0 && (
                    <div className="col-span-full text-center py-20 text-gray-500 bg-[#1e2126] rounded-2xl border border-white/5">
                        <p className="text-xl">Cari hesap kaydı bulunmuyor.</p>
                    </div>
                )}
            </div>

            {/* Tahsilat Modalı */}
            {showCollectModal && selectedCustomer && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
                    <div className="bg-[#1a1d21] rounded-2xl w-full max-w-sm border border-white/10 shadow-2xl animate-scale-in p-6">
                        <div className="text-center">
                            <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
                                💸
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">Tahsilat Yöntemi</h3>
                            <p className="text-gray-400 mb-6">
                                <span className="text-white font-bold">{selectedCustomer}</span> için <span className="text-green-500 font-bold">{Number(selectedOrder.totalDebt).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</span> tutarındaki borcu nasıl tahsil etmek istersiniz?
                            </p>

                            <div className="grid grid-cols-2 gap-4 mb-4">
                                <button
                                    onClick={() => confirmCollect('cash')}
                                    className="bg-green-600 hover:bg-green-700 text-white p-6 rounded-2xl font-bold text-xl flex flex-col items-center gap-3 transition-transform active:scale-95 shadow-xl"
                                >
                                    <span className="text-3xl">💵</span> Nakit
                                </button>
                                <button
                                    onClick={() => confirmCollect('credit_card')}
                                    className="bg-blue-600 hover:bg-blue-700 text-white p-6 rounded-2xl font-bold text-xl flex flex-col items-center gap-3 transition-transform active:scale-95 shadow-xl"
                                >
                                    <span className="text-3xl">💳</span> Kart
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
