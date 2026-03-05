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
    const [isConsolidated, setIsConsolidated] = useState(true); // Siparişleri birleştirerek mi yoksa tek tek mi göster?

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

    return (
        <div className="space-y-6 pb-20 relative min-h-screen bg-gray-50 dark:bg-[#1a1d21] transition-colors duration-300 p-4 lg:p-6">
            {notification && (
                <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl z-[300] text-white font-bold animate-bounce ${notification.type === 'error' ? 'bg-red-600' : 'bg-green-600'}`}>
                    {notification.message}
                </div>
            )}

            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-center bg-white dark:bg-[#1e2126] p-4 lg:p-6 rounded-2xl border border-gray-200 dark:border-white/5 gap-4 shadow-sm dark:shadow-md transition-colors duration-300">
                <div>
                    <h2 className="text-2xl lg:text-3xl font-bold text-gray-800 dark:text-white flex items-center gap-3">
                        <span className="bg-orange-500/10 p-2 rounded-xl text-orange-500">📒</span>
                        Cari Hesaplar
                    </h2>
                    <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">Açık hesaplar ve müşteri borç takibi.</p>
                </div>
                <div className="bg-red-500/10 border border-red-500/20 px-6 py-3 rounded-2xl flex flex-col items-center">
                    <span className="text-red-500 dark:text-red-400 font-black text-xl lg:text-2xl">
                        {orders.reduce((sum, o) => sum + parseFloat(o.total_amount), 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺
                    </span>
                    <span className="text-gray-500 text-[10px] font-bold uppercase tracking-tighter">Toplam Alacak</span>
                </div>
            </div>

            {/* Customer Groups Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 lg:gap-6">
                {Object.values(groupedAccounts).map((group, index) => (
                    <div key={index}
                        className="bg-white dark:bg-[#2a2e35] rounded-2xl shadow-sm dark:shadow-lg border border-gray-100 dark:border-transparent hover:border-orange-500 dark:hover:border-orange-500 transition-all cursor-pointer group/card flex flex-col overflow-hidden h-full active:scale-[0.98]"
                        onClick={() => {
                            setSelectedAccount(group);
                            setViewMode('detail');
                        }}
                    >
                        <div className="p-5 bg-gray-50/50 dark:bg-[#252830] border-b border-gray-100 dark:border-white/5 flex justify-between items-start">
                            <div className="flex-1">
                                <h3 className="text-lg font-bold text-gray-800 dark:text-white group-hover/card:text-orange-500 transition-colors uppercase truncate">{group.name}</h3>
                                <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 flex flex-col gap-0.5">
                                    <span className="flex items-center gap-1.5"><span className="opacity-60">📦</span> {group.orders.length} Sipariş</span>
                                    <span className="flex items-center gap-1.5"><span className="opacity-60">🕒</span> Son: {new Date(group.lastDate).toLocaleDateString('tr-TR')}</span>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-lg font-black text-orange-600 dark:text-orange-500">{Number(group.totalDebt).toLocaleString('tr-TR')} ₺</div>
                            </div>
                        </div>

                        <div className="flex-1 p-5 space-y-2">
                            {Object.values(
                                group.orders.flatMap(o => o.items).reduce((acc, item) => {
                                    if (!acc[item.name]) { acc[item.name] = { ...item, quantity: 0 }; }
                                    acc[item.name].quantity += item.quantity;
                                    return acc;
                                }, {})
                            ).slice(0, 4).map((item, idx) => (
                                <div key={idx} className="flex justify-between text-xs text-gray-600 dark:text-gray-400">
                                    <span className="truncate">{item.quantity}x {item.name}</span>
                                </div>
                            ))}
                            {group.orders.flatMap(o => o.items).length > 4 && (
                                <div className="text-[10px] text-gray-400 italic">... ve dahası</div>
                            )}
                        </div>

                        <div className="p-3 bg-orange-600/5 dark:bg-orange-600/10 text-orange-600 dark:text-orange-500 text-[10px] font-bold text-center uppercase tracking-widest group-hover/card:bg-orange-600 group-hover/card:text-white transition-all border-t border-orange-500/10">
                            Detaylı İncele ➔
                        </div>
                    </div>
                ))}
            </div>

            {orders.length === 0 && (
                <div className="flex flex-col items-center justify-center py-32 text-gray-400">
                    <span className="text-6xl mb-4 opacity-20">📒</span>
                    <p className="text-lg font-medium italic">Henüz cari hesap kaydı bulunmuyor.</p>
                </div>
            )}

            {/* --- DETAY MODAL (POPUP) --- */}
            {viewMode === 'detail' && selectedAccount && (
                <div className="fixed inset-0 z-[250] flex items-center justify-center p-2 lg:p-6 animate-fade-in">
                    {/* Backdrop with Blur */}
                    <div className="absolute inset-0 bg-[#0a0c10]/80 backdrop-blur-md" onClick={() => setViewMode('list')} />

                    {/* Modal Content */}
                    <div className="relative bg-gray-50 dark:bg-[#1a1d21] w-full max-w-[95%] h-[92%] rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.5)] border border-white/10 flex flex-col overflow-hidden animate-scale-in">

                        {/* Modal Header */}
                        <div className="p-4 lg:p-6 bg-white dark:bg-[#1e2126] border-b border-gray-200 dark:border-white/5 flex justify-between items-center shrink-0">
                            <div className="flex items-center gap-4">
                                <button onClick={() => setViewMode('list')} className="w-10 h-10 lg:w-12 lg:h-12 flex items-center justify-center bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-white rounded-2xl hover:bg-orange-600 hover:text-white transition-all shadow-sm active:scale-90">
                                    <span className="text-2xl">✕</span>
                                </button>
                                <div>
                                    <h2 className="text-2xl lg:text-3xl font-black text-gray-800 dark:text-white flex items-center gap-3 uppercase">
                                        {selectedAccount.name}
                                    </h2>
                                    <div className="flex items-center gap-2 text-xs lg:text-sm font-bold text-orange-600 mt-1 uppercase tracking-tighter">
                                        <span className="bg-orange-500/20 px-2 py-0.5 rounded">CARİ HESAP DETAYI</span>
                                        <span className="text-gray-400">•</span>
                                        <span>Toplam Borç: {selectedAccount.totalDebt.toLocaleString('tr-TR')} ₺</span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={() => printCariGroup(selectedAccount)} className="bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-white p-3 lg:p-4 rounded-2xl hover:bg-orange-500 hover:text-white transition-all shadow-sm border border-gray-300 dark:border-white/5">
                                    <span className="text-xl">🖨️</span>
                                </button>
                                <button
                                    onClick={() => setIsConsolidated(!isConsolidated)}
                                    className={`px-6 py-2 rounded-2xl font-bold transition-all border ${isConsolidated ? 'bg-purple-600 text-white border-purple-400' : 'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-white/10'}`}
                                >
                                    {isConsolidated ? 'Siparişleri Ayır' : 'Siparişleri Birleştir'}
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 flex flex-row overflow-hidden p-2 lg:p-4 gap-2 lg:gap-4">
                            {/* 1. KATEGORİLER (15%) */}
                            <div className="w-[18%] lg:w-[15%] flex flex-col bg-white dark:bg-[#1e2126] rounded-2xl overflow-hidden border border-gray-200 dark:border-white/5 shadow-sm">
                                <div className="p-3 border-b border-gray-100 dark:border-white/5 bg-gray-100 dark:bg-[#252830]">
                                    <h3 className="text-gray-500 dark:text-gray-400 text-[10px] font-black uppercase text-center tracking-widest">Kategoriler</h3>
                                </div>
                                <div className="flex-1 overflow-y-auto p-2 lg:p-3 space-y-2 custom-scrollbar">
                                    {categories.map(cat => (
                                        <button
                                            key={cat.id || 'all'}
                                            onClick={() => setActiveCategory(cat.id)}
                                            className={`w-full px-2 py-4 lg:py-6 rounded-2xl text-center transition-all font-black text-xs lg:text-sm shadow-sm active:scale-95 ${activeCategory === cat.id ? 'bg-orange-500 text-white shadow-orange-500/30' : 'bg-gray-50 dark:bg-[#2a2e35] text-gray-600 dark:text-gray-300 hover:bg-orange-500/10'}`}
                                        >
                                            {cat.name}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 2. ÜRÜNLER (55%) */}
                            <div className="w-[50%] lg:w-[55%] flex flex-col bg-white dark:bg-[#1e2126] rounded-2xl overflow-hidden border border-gray-200 dark:border-white/5 shadow-sm">
                                <div className="p-3 lg:p-4 border-b border-gray-100 dark:border-white/5 bg-gray-100 dark:bg-[#252830] flex justify-between items-center">
                                    <h3 className="text-gray-800 dark:text-gray-200 text-sm lg:text-base font-black uppercase tracking-tight">
                                        {activeCategory === null ? 'Tüm Ürünler' : categories.find(c => c.id === activeCategory)?.name || 'Ürünler'}
                                    </h3>
                                    <span className="text-[10px] lg:text-xs text-gray-500 font-bold px-3 py-1 bg-white dark:bg-white/5 rounded-full border border-gray-200 dark:border-white/5">{activeCategory ? products.filter(p => p.category_id === activeCategory).length : products.length} Ürün</span>
                                </div>
                                <div className="flex-1 overflow-y-auto p-3 lg:p-5 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 lg:gap-4 content-start custom-scrollbar">
                                    {(activeCategory ? products.filter(p => p.category_id === activeCategory) : products).map(prod => (
                                        <div
                                            key={prod.id}
                                            onClick={() => addToDetailCart(prod)}
                                            className="bg-gray-50 dark:bg-[#2a2e35] rounded-2xl cursor-pointer hover:border-orange-500 active:scale-95 transition-all flex flex-col h-40 border border-gray-200 dark:border-white/5 shadow-sm overflow-hidden group/prod"
                                        >
                                            <div className="h-24 w-full bg-white dark:bg-[#1e2126] flex items-center justify-center overflow-hidden border-b border-gray-200 dark:border-white/5 relative">
                                                {prod.image_url ? (
                                                    <img src={prod.image_url} alt={prod.name} className="w-full h-full object-cover group-hover/prod:scale-110 transition-transform duration-500" />
                                                ) : (
                                                    <span className="text-4xl">🍔</span>
                                                )}
                                                <div className="absolute top-2 right-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-sm font-bold">
                                                    {prod.price} ₺
                                                </div>
                                            </div>
                                            <div className="p-3 text-center flex-1 flex flex-col justify-center">
                                                <div className="font-black text-gray-800 dark:text-gray-100 text-[11px] lg:text-[13px] leading-tight line-clamp-2 uppercase">{prod.name}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* 3. SEPET VE HESAP (30%) */}
                            <div className="w-[32%] lg:w-[30%] flex flex-col gap-4 overflow-hidden">
                                {/* Yeni Sipariş Sepeti */}
                                <div className="flex-[0.6] bg-white dark:bg-[#2a2e35] rounded-2xl border-l-[6px] border-orange-500 flex flex-col shadow-xl overflow-hidden min-h-0 border border-gray-200 dark:border-transparent">
                                    <div className="p-4 border-b border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-[#252830] flex justify-between items-center">
                                        <h2 className="text-sm font-black text-gray-800 dark:text-white uppercase tracking-widest">🛒 Yeni Ekleme</h2>
                                        <button onClick={() => setShowCustomItemModal(true)} className="bg-purple-600 hover:bg-purple-700 text-white text-[11px] px-3 py-1.5 rounded-xl font-black transition-all active:scale-[0.9] shadow-lg shadow-purple-600/20">
                                            + ÖZEL ÜRÜN
                                        </button>
                                    </div>
                                    <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                                        {detailCart.map((item, index) => (
                                            <div key={index} className="flex flex-col bg-gray-50 dark:bg-[#1e2126] p-4 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm relative animate-slide-right">
                                                <div className="flex justify-between items-start mb-4">
                                                    <div className="text-gray-800 dark:text-white text-sm font-black flex-1 uppercase">{item.name}</div>
                                                    <div className="text-orange-600 dark:text-orange-400 font-black text-sm ml-2">{item.price} ₺</div>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-3 bg-white dark:bg-[#2a2e35] rounded-2xl p-1 shadow-inner border border-gray-200 dark:border-white/5">
                                                        <button onClick={() => setDetailCart(prev => prev.map((it, i) => i === index ? { ...it, quantity: it.quantity - 1 } : it).filter(it => it.quantity > 0))} className="w-10 h-10 lg:w-12 lg:h-12 rounded-xl bg-gray-100 dark:bg-[#32363e] text-gray-800 dark:text-white flex items-center justify-center font-black text-xl hover:bg-red-500 hover:text-white transition-colors">-</button>
                                                        <span className="text-gray-800 dark:text-white font-black w-8 text-center text-lg">{item.quantity}</span>
                                                        <button onClick={() => setDetailCart(prev => prev.map((it, i) => i === index ? { ...it, quantity: it.quantity + 1 } : it))} className="w-10 h-10 lg:w-12 lg:h-12 rounded-xl bg-gray-100 dark:bg-[#32363e] text-gray-800 dark:text-white flex items-center justify-center font-black text-xl hover:bg-green-500 hover:text-white transition-colors">+</button>
                                                    </div>
                                                    <button onClick={() => setDetailCart(prev => prev.filter((_, i) => i !== index))} className="bg-red-500/10 text-red-500 w-10 h-10 rounded-xl flex items-center justify-center hover:bg-red-500 hover:text-white transition-all text-xl">🗑️</button>
                                                </div>
                                            </div>
                                        ))}
                                        {detailCart.length === 0 && <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4 opacity-40">
                                            <span className="text-5xl">🛒</span>
                                            <p className="text-xs font-black uppercase tracking-widest text-center">Eklenecek Ürün Seçin</p>
                                        </div>}
                                    </div>
                                    <div className="p-4 lg:p-6 bg-gray-50 dark:bg-[#252830] border-t border-gray-200 dark:border-white/10">
                                        <div className="flex justify-between items-center mb-6">
                                            <span className="text-gray-500 dark:text-gray-400 text-sm font-bold uppercase tracking-widest">TOPLAM EKLEME:</span>
                                            <span className="text-orange-600 dark:text-orange-500 font-black text-3xl">{detailCart.reduce((sum, item) => sum + (item.price * item.quantity), 0).toFixed(2)} ₺</span>
                                        </div>
                                        <button
                                            onClick={handleSaveDetailOrder}
                                            className="w-full bg-orange-600 hover:bg-orange-700 text-white py-5 rounded-2xl font-black text-xl transition-all active:scale-[0.98] shadow-[0_10px_30px_rgba(234,88,12,0.3)] uppercase tracking-wide disabled:opacity-50 disabled:cursor-not-allowed"
                                            disabled={detailCart.length === 0}
                                        >
                                            BORCA EKLE
                                        </button>
                                    </div>
                                </div>

                                {/* Geçmiş Cari Adisyonlar */}
                                <div className="flex-[0.4] bg-white dark:bg-[#1e2126] rounded-2xl border border-gray-200 dark:border-white/5 flex flex-col overflow-hidden min-h-0 shadow-sm">
                                    <div className="p-3 lg:p-4 border-b border-gray-100 dark:border-white/5 bg-gray-100 dark:bg-[#252830] flex justify-between items-center">
                                        <h2 className="text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-[0.2em]">📋 Açık Adisyonlar</h2>
                                    </div>
                                    <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-3">
                                        {isConsolidated ? (
                                            /* Consolidated View */
                                            <div className="bg-gray-50 dark:bg-[#252830] p-4 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm">
                                                <div className="text-[10px] font-black text-gray-400 mb-3 border-b border-gray-200 dark:border-white/10 pb-2 uppercase tracking-widest">TÜM BİRLEŞTİRİLMİŞ ÜRÜNLER</div>
                                                <div className="space-y-3">
                                                    {Object.values(
                                                        selectedAccount.orders.flatMap(o => o.items.map(it => ({ ...it, orderId: o.id })))
                                                            .reduce((acc, item) => {
                                                                const key = item.product_id + (item.name || '');
                                                                if (!acc[key]) {
                                                                    acc[key] = { ...item, originalOrders: [] };
                                                                }
                                                                acc[key].quantity += item.quantity;
                                                                acc[key].originalOrders.push({ id: item.orderId, quantity: item.quantity });
                                                                return acc;
                                                            }, {})
                                                    ).map((it, idx) => (
                                                        <div key={idx} className="flex flex-col bg-white dark:bg-[#1a1d21] p-3 rounded-xl border border-gray-100 dark:border-white/5 shadow-sm">
                                                            <div className="flex justify-between items-center mb-2">
                                                                <span className="text-sm font-black text-gray-800 dark:text-gray-200 uppercase">{it.name}</span>
                                                                <span className="text-orange-600 dark:text-orange-400 font-bold">{(it.price * it.quantity).toFixed(2)} ₺</span>
                                                            </div>
                                                            <div className="flex items-center justify-between">
                                                                <div className="flex items-center gap-3 bg-gray-50 dark:bg-[#2a2e35] p-1 rounded-xl border border-gray-200 dark:border-white/5">
                                                                    <button
                                                                        onClick={async () => {
                                                                            // Decrease from the first available order
                                                                            const targetOrder = selectedAccount.orders.find(o => o.items.some(i => i.product_id === it.product_id));
                                                                            if (targetOrder) await updateOrderItemQuantity(targetOrder, it.product_id, -1);
                                                                        }}
                                                                        className="w-10 h-10 rounded-lg bg-white dark:bg-[#32363e] text-gray-800 dark:text-white flex items-center justify-center font-black text-xl hover:bg-red-500 hover:text-white transition-colors shadow-sm"
                                                                    >
                                                                        -
                                                                    </button>
                                                                    <span className="text-gray-800 dark:text-white font-black w-6 text-center">{it.quantity}</span>
                                                                    <button
                                                                        onClick={async () => {
                                                                            const targetOrder = selectedAccount.orders.find(o => o.items.some(i => i.product_id === it.product_id));
                                                                            if (targetOrder) await updateOrderItemQuantity(targetOrder, it.product_id, 1);
                                                                        }}
                                                                        className="w-10 h-10 rounded-lg bg-white dark:bg-[#32363e] text-gray-800 dark:text-white flex items-center justify-center font-black text-xl hover:bg-green-500 hover:text-white transition-colors shadow-sm"
                                                                    >
                                                                        +
                                                                    </button>
                                                                </div>
                                                                <button
                                                                    onClick={async () => {
                                                                        // Remove from all orders
                                                                        for (const ordRef of it.originalOrders) {
                                                                            const order = selectedAccount.orders.find(o => o.id === ordRef.id);
                                                                            if (order) await removeOrderItem(order, it.product_id);
                                                                        }
                                                                    }}
                                                                    className="text-red-500 hover:text-red-700 text-sm font-black uppercase tracking-tighter"
                                                                >
                                                                    SİL
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="text-right mt-4 pt-2 border-t border-gray-200 dark:border-white/10 font-black text-orange-600 dark:text-yellow-500 text-xl">
                                                    BORÇ TOPLAMI: {Number(selectedAccount.totalDebt).toFixed(2)} ₺
                                                </div>
                                            </div>
                                        ) : (
                                            /* Individual View */
                                            selectedAccount.orders.map(order => (
                                                <div key={order.id} className="bg-gray-50 dark:bg-[#252830] p-4 rounded-xl border border-gray-200 dark:border-white/10 shadow-sm">
                                                    <div className="flex justify-between text-[10px] font-black text-gray-400 mb-3 border-b border-gray-200 dark:border-white/10 pb-2">
                                                        <span>ADİSYON #{order.id}</span>
                                                        <span>{new Date(order.created_at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                                                    </div>
                                                    <div className="space-y-3">
                                                        {order.items.map((it, idx) => (
                                                            <div key={idx} className="flex flex-col bg-white dark:bg-[#1a1d21] p-3 rounded-xl border border-gray-100 dark:border-white/5 shadow-sm">
                                                                <div className="flex justify-between items-center mb-2">
                                                                    <span className="text-sm font-black text-gray-800 dark:text-gray-200 uppercase">{it.name}</span>
                                                                    <span className="text-orange-600 dark:text-orange-400 font-bold">{(it.price * it.quantity).toFixed(2)} ₺</span>
                                                                </div>
                                                                <div className="flex items-center justify-between">
                                                                    <div className="flex items-center gap-3 bg-gray-50 dark:bg-[#2a2e35] p-1 rounded-xl border border-gray-200 dark:border-white/5">
                                                                        <button
                                                                            onClick={() => updateOrderItemQuantity(order, it.product_id, -1)}
                                                                            className="w-10 h-10 rounded-lg bg-white dark:bg-[#32363e] text-gray-800 dark:text-white flex items-center justify-center font-black text-xl hover:bg-red-500 hover:text-white transition-colors shadow-sm"
                                                                        >
                                                                            -
                                                                        </button>
                                                                        <span className="text-gray-800 dark:text-white font-black w-6 text-center">{it.quantity}</span>
                                                                        <button
                                                                            onClick={() => updateOrderItemQuantity(order, it.product_id, 1)}
                                                                            className="w-10 h-10 rounded-lg bg-white dark:bg-[#32363e] text-gray-800 dark:text-white flex items-center justify-center font-black text-xl hover:bg-green-500 hover:text-white transition-colors shadow-sm"
                                                                        >
                                                                            +
                                                                        </button>
                                                                    </div>
                                                                    <button
                                                                        onClick={() => removeOrderItem(order, it.product_id)}
                                                                        className="text-red-500 hover:text-red-700 text-sm font-black uppercase tracking-tighter"
                                                                    >
                                                                        SİL
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <div className="text-right mt-4 pt-2 border-t border-gray-200 dark:border-white/10 font-black text-orange-600 dark:text-yellow-500 text-lg">
                                                        {Number(order.total_amount).toFixed(2)} ₺
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                    <div className="p-4 bg-gray-100 dark:bg-[#252830] flex gap-2">
                                        <button
                                            onClick={() => handleCollectClick(selectedAccount)}
                                            className="flex-1 bg-green-600 hover:bg-green-700 text-white py-4 rounded-2xl font-black text-base shadow-xl active:scale-95 transition-all"
                                        >
                                            💰 BORCU KAPAT
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* --- ÖZEL ÜRÜN MODAL --- */}
            {showCustomItemModal && (
                <div className="fixed inset-0 bg-black/90 backdrop-blur-xl z-[350] flex items-center justify-center p-4 lg:p-10 animate-fade-in">
                    <div className="bg-white dark:bg-[#252830] w-full max-w-lg rounded-[40px] border border-gray-200 dark:border-white/10 shadow-[0_0_100px_rgba(0,0,0,0.5)] p-10 animate-scale-in">
                        <div className="text-center mb-10">
                            <div className="w-24 h-24 bg-purple-500/20 text-purple-500 rounded-full flex items-center justify-center mx-auto mb-6 text-5xl shadow-inner animate-pulse">
                                ⭐
                            </div>
                            <h3 className="text-3xl font-black text-gray-800 dark:text-white uppercase tracking-tight">Özel Ürün Tanımla</h3>
                            <p className="text-gray-500 dark:text-gray-400 mt-2 text-base">Bu ürünü sadece bu sipariş için oluşturun.</p>
                        </div>

                        <div className="space-y-6">
                            <div>
                                <label className="block text-gray-500 dark:text-gray-400 text-xs font-black uppercase tracking-widest mb-3 ml-2">Ürün İsmi</label>
                                <input type="text" className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-6 rounded-3xl border border-gray-200 dark:border-white/10 outline-none text-2xl font-black focus:border-purple-500 transition-colors placeholder:text-gray-300 dark:placeholder:text-gray-700" placeholder="Örn: Açık Çay" value={customItem.name} onChange={e => setCustomItem(prev => ({ ...prev, name: e.target.value }))} autoFocus />
                            </div>
                            <div>
                                <label className="block text-gray-500 dark:text-gray-400 text-xs font-black uppercase tracking-widest mb-3 ml-2">Birim Fiyat (TL)</label>
                                <input type="number" className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-6 rounded-3xl border border-gray-200 dark:border-white/10 outline-none text-3xl font-black focus:border-purple-500 transition-colors" placeholder="0.00" value={customItem.price} onChange={e => setCustomItem(prev => ({ ...prev, price: e.target.value }))} />
                            </div>
                        </div>

                        <div className="flex gap-4 mt-12">
                            <button onClick={() => setShowCustomItemModal(false)} className="flex-1 py-6 bg-gray-200 dark:bg-gray-700 rounded-3xl text-gray-700 dark:text-white font-black text-xl hover:bg-gray-300 dark:hover:bg-gray-600 transition-all active:scale-95 uppercase">Vazgeç</button>
                            <button onClick={() => {
                                if (!customItem.name || !customItem.price) return alert("Hata: İsim ve fiyat girilmedil!");
                                setDetailCart(prev => [...prev, {
                                    product_id: 'custom_' + Date.now(),
                                    name: customItem.name.toUpperCase(),
                                    price: parseFloat(customItem.price),
                                    quantity: 1,
                                    isCustom: true
                                }]);
                                setShowCustomItemModal(false);
                                setCustomItem({ name: '', price: '' });
                            }} className="flex-1 py-6 bg-purple-600 hover:bg-purple-700 rounded-3xl text-white font-black text-xl shadow-2xl shadow-purple-600/30 transition-all active:scale-95 uppercase">Sepete Ekle</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Tahsilat Modalı */}
            {showCollectModal && selectedCustomer && (
                <div className="fixed inset-0 bg-black/90 backdrop-blur-xl z-[400] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-[#1a1d21] rounded-[40px] w-full max-w-lg border border-gray-200 dark:border-white/10 shadow-[0_0_100px_rgba(0,0,0,0.5)] animate-scale-in p-10">
                        <div className="text-center">
                            <div className="w-24 h-24 bg-green-500/20 text-green-500 rounded-full flex items-center justify-center mx-auto mb-8 text-6xl shadow-inner animate-pulse">
                                💸
                            </div>
                            <h3 className="text-3xl font-black text-gray-800 dark:text-white mb-3 uppercase tracking-tight">Ödeme Al</h3>
                            <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 leading-relaxed px-4">
                                <span className="text-gray-800 dark:text-white font-black underline decoration-orange-500 underline-offset-4">{selectedCustomer}</span> için <span className="text-green-600 dark:text-green-400 font-black text-3xl block mt-4">{Number(selectedOrder.totalDebt).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺</span> tutarındaki borcu tahsil et.
                            </p>

                            <div className="grid grid-cols-2 gap-6 mb-10">
                                <button
                                    onClick={() => confirmCollect('cash')}
                                    className="bg-green-600 hover:bg-green-700 text-white p-8 rounded-[32px] font-black text-2xl flex flex-col items-center gap-4 transition-all active:scale-95 shadow-2xl shadow-green-600/30 border-b-8 border-green-800"
                                >
                                    <span className="text-5xl">💵</span>
                                    <span className="uppercase tracking-widest">NAKİT</span>
                                </button>
                                <button
                                    onClick={() => confirmCollect('credit_card')}
                                    className="bg-blue-600 hover:bg-blue-700 text-white p-8 rounded-[32px] font-black text-2xl flex flex-col items-center gap-4 transition-all active:scale-95 shadow-2xl shadow-blue-600/30 border-b-8 border-blue-800"
                                >
                                    <span className="text-5xl">💳</span>
                                    <span className="uppercase tracking-widest">KART</span>
                                </button>
                            </div>
                            <button
                                onClick={() => setShowCollectModal(false)}
                                className="text-gray-400 hover:text-red-500 font-black text-lg py-2 uppercase tracking-widest transition-colors"
                            >
                                ✕ Vazgeç
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CariAccounts;

