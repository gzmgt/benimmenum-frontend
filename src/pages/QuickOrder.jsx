import React, { useState, useEffect, useContext } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';
import { SocketContext } from '../context/SocketContext';

const QuickOrder = () => {
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [paymentMethod, setPaymentMethod] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [notification, setNotification] = useState(null);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };
    const [activeCategory, setActiveCategory] = useState(null);
    const [cart, setCart] = useState([]);
    const [confirmState, setConfirmState] = useState({ type: null, step: 0 });

    // Cariye Yolla Popup State
    const [showCustomerPopup, setShowCustomerPopup] = useState(false);

    // Müşteri Seçimi için State
    const [customers, setCustomers] = useState([]);
    const [selectedCustomer, setSelectedCustomer] = useState(null);

    // Edit Modal State
    const [editingItem, setEditingItem] = useState(null);
    const [showCustomItemModal, setShowCustomItemModal] = useState(false);
    const [customItem, setCustomItem] = useState({ name: '', price: '' });

    // Socket Bağlantısı
    const socket = useContext(SocketContext);

    const fetchCustomers = async () => {
        try {
            const custRes = await api.get('/customers/active');
            const quickSaleCustomer = { id: 'quick_sale', name: '⚡ Hızlı Satış', isVirtual: true, table_id: 1 };

            // Deduplicate
            const uniqueCustomers = [];
            const seenNames = new Set();
            custRes.data.forEach(c => {
                const normalized = c.name.trim().toLowerCase();
                if (!seenNames.has(normalized)) {
                    seenNames.add(normalized);
                    uniqueCustomers.push(c);
                }
            });

            setCustomers([quickSaleCustomer, ...uniqueCustomers]);
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => {
        const fetchMenuAndCustomers = async () => {
            try {
                // Not: Hızlı Satış için varsayılan olarak "Ana Salon" (ID: 1) müşterilerini çekiyoruz
                const [catRes, prodRes, custRes] = await Promise.all([
                    api.get('/categories'),
                    api.get('/products'),
                    api.get('/customers/active') // Fetch ALL active customers from all tables
                ]);
                setCategories([{ id: null, name: 'Tüm Ürünler' }, ...catRes.data]);
                setProducts(prodRes.data);

                // Add Virtual 'Quick Sale' Customer
                const quickSaleCustomer = { id: 'quick_sale', name: '⚡ Hızlı Satış', isVirtual: true, table_id: 1 };

                // Deduplicate customers by name
                const uniqueCustomers = [];
                const seenNames = new Set();

                custRes.data.forEach(c => {
                    const normalized = c.name.trim().toLowerCase();
                    if (!seenNames.has(normalized)) {
                        seenNames.add(normalized);
                        uniqueCustomers.push(c);
                    }
                });

                setCustomers([quickSaleCustomer, ...uniqueCustomers]);

                // Default select 'Quick Sale'
                if (!selectedCustomer) setSelectedCustomer(quickSaleCustomer);

                if (catRes.data.length > 0) setActiveCategory(null);
            } catch (error) {
                console.error("Veriler yüklenirken hata:", error);
            }
        };
        fetchMenuAndCustomers();

        if (socket) {
            socket.on('table_updated', fetchCustomers);
            socket.on('new_order', fetchCustomers); // Sipariş girilince de yenile (belki yeni müşteri oluştu)
        }
        return () => {
            if (socket) {
                socket.off('table_updated', fetchCustomers);
                socket.off('new_order', fetchCustomers);
            }
        };
    }, [socket]); // Socket dependency

    const addToCart = (product) => {
        setCart(prev => {
            // Sadece notu olmayan ve ekstra ücreti olmayan (saf) ürünü bul
            const existingIndex = prev.findIndex(item => item.product_id === product.id && !item.note && !item.extraPrice);

            if (existingIndex !== -1) {
                const newCart = [...prev];
                newCart[existingIndex].quantity += 1;
                return newCart;
            }
            return [...prev, {
                product_id: product.id,
                name: product.name,
                price: product.price,
                basePrice: product.price,
                quantity: 1
            }];
        });
    };

    const removeFromCart = (index) => {
        setCart(cart.filter((_, i) => i !== index));
    };

    const updateQuantity = (index, delta) => {
        setCart(prev => {
            const newCart = [...prev];
            newCart[index].quantity += delta;
            return newCart.filter(item => item.quantity > 0);
        });
    };

    const handlePaymentClick = (method) => {
        if (method === 'cariye_yolla') {
            if (cart.length === 0) return showNotification('Burası boş! Müşteriye yollamak için ürün ekleyin.', 'error');
            setShowCustomerPopup(true);
            return;
        }

        // Nakit/Kart (varsayılan Hızlı Satış müşteri olmadan da ödemeyi alır)
        if (confirmState.type === method && confirmState.step === 1) {
            handlePayment(method);
            setConfirmState({ type: null, step: 0 });
        } else {
            setConfirmState({ type: method, step: 1 });
            setTimeout(() => setConfirmState(prev => prev.type === method ? { type: null, step: 0 } : prev), 3000);
        }
    };

    const handlePayment = async (method, overrideCustomerId = null) => {
        if (cart.length === 0) return alert('Sepet boş!');
        const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

        // Cariye gönderiliyorsa overrideCustomer kimliğine gitmeli, yoksa hızlı satış (null) veya seçili
        const finalCustomerId = overrideCustomerId || (selectedCustomer?.id === 'quick_sale' ? null : selectedCustomer?.id);

        try {
            const res = await api.post('/orders', {
                items: cart.map(item => ({
                    product_id: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? null : item.product_id,
                    custom_name: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? item.name : null,
                    name: item.name,
                    price: item.price,
                    quantity: item.quantity
                })),
                total_amount: total,
                table_id: selectedCustomer?.table_id || 1,
                customer_id: finalCustomerId,
                status: method === 'cariye_yolla' ? 'cari' : 'completed',
                payment_method: method
            });
            showNotification('✅ İşlem Tamamlandı!');

            // ===== YAZDIRMA (PRINTER) İŞLEMİ =====
            if (window.Capacitor && window.Capacitor.isNativePlatform()) {
                const adminSettings = localStorage.getItem('adminSettings');
                if (adminSettings) {
                    const settings = JSON.parse(adminSettings);
                    if (settings.printerIp && settings.printerIp.trim() !== '') {
                        import('../utils/nativePrinter').then(({ printNativeTCP }) => {
                            const printData = {
                                table_name: overrideCustomerId ? customers.find(c => c.id === overrideCustomerId)?.name : (selectedCustomer?.name || 'Hızlı S.'),
                                order_id: res.data.orderId,
                                items: cart,
                                total_amount: total,
                                payment_method: method
                            };
                            printNativeTCP(settings.printerIp, printData).catch(e => console.error("Yazıcı hatası:", e));
                        });
                    }
                }
            }
            // ===================================

            setCart([]);
            setConfirmState({ type: null, step: 0 });
            setShowCustomerPopup(false);

            // Fetch new customer list
            const custRes = await api.get('/customers/active');
            const quickSaleCustomer = { id: 'quick_sale', name: '⚡ Hızlı Satış', isVirtual: true, table_id: 1 };

            // Deduplicate customers by name logic safely
            const uniqueCustomers = [];
            const seenNames = new Set();
            custRes.data.forEach(c => {
                const normalized = c.name.trim().toLowerCase();
                if (!seenNames.has(normalized)) {
                    seenNames.add(normalized);
                    uniqueCustomers.push(c);
                }
            });

            setCustomers([quickSaleCustomer, ...uniqueCustomers]);
            setSelectedCustomer(quickSaleCustomer);

        } catch (error) {
            console.error(error);
            alert('❌ İşlem başarısız: ' + (error.response?.data?.error || error.message));
        }
    };

    const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    const filteredProducts = activeCategory
        ? products.filter(p => p.category_id === activeCategory)
        : products;

    return (
        <div className="flex flex-row h-[calc(100vh-6rem)] w-full gap-4 overflow-hidden relative">
            {notification && (
                <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl z-50 text-white font-bold animate-bounce ${notification.type === 'error' ? 'bg-red-600' : 'bg-green-600'}`}>
                    {notification.message}
                </div>
            )}

            {/* 1. SÜTUN: KATEGORİLER (15%) */}
            <div className="w-[15%] flex flex-col bg-white dark:bg-[#1e2126] rounded-xl overflow-hidden border border-gray-200 dark:border-white/5">
                <div className="p-3 border-b border-gray-200 dark:border-white/5 bg-gray-50 dark:bg-[#252830]">
                    <h3 className="text-gray-500 dark:text-gray-400 text-xs font-bold uppercase text-center">Kategoriler</h3>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-2 scrollbar-thin">
                    {categories.map(cat => (
                        <button
                            key={cat.id || 'all'}
                            onClick={() => setActiveCategory(cat.id)}
                            className={`w-full px-2 py-4 rounded-xl text-center transition-colors font-bold text-sm lg:text-base ${activeCategory === cat.id
                                ? 'bg-orange-500 text-white shadow-lg'
                                : 'bg-gray-100 dark:bg-[#2a2e35] text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#32363e]'
                                }`}
                        >
                            {cat.name}
                        </button>
                    ))}
                </div>
            </div>

            {/* 2. SÜTUN: ÜRÜNLER (70%) */}
            <div className="w-[70%] flex flex-col bg-white dark:bg-[#1e2126] rounded-xl overflow-hidden border border-gray-200 dark:border-white/5">
                <div className="p-4 border-b border-gray-200 dark:border-white/5 bg-gray-50 dark:bg-[#252830] flex justify-between items-center">
                    <h3 className="text-gray-600 dark:text-gray-400 text-sm font-bold uppercase">
                        {activeCategory === null ? 'Tüm Ürünler' : categories.find(c => c.id === activeCategory)?.name || 'Ürünler'}
                    </h3>
                    <div className="flex items-center gap-4">
                        <span className="text-xs text-gray-500 dark:text-gray-400 px-3 py-1 bg-gray-200 dark:bg-white/5 rounded-full">{filteredProducts.length} Ürün</span>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 content-start">
                    {filteredProducts.map(prod => (
                        <div
                            key={prod.id}
                            onClick={() => addToCart(prod)}
                            className="bg-gray-50 dark:bg-[#2a2e35] rounded-xl cursor-pointer hover:bg-gray-100 dark:hover:bg-[#32363e] active:scale-95 transition-all border border-gray-100 dark:border-transparent hover:border-orange-500/50 group overflow-hidden flex flex-col h-36 shadow-md"
                        >
                            <div className="h-20 w-full bg-gray-200 dark:bg-[#1e2126] flex items-center justify-center overflow-hidden border-b border-gray-100 dark:border-white/5 relative">
                                {prod.image_url ? (
                                    <img
                                        src={prod.image_url}
                                        alt={prod.name}
                                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                                        onError={(e) => { e.target.style.display = 'none'; e.target.parentElement.classList.add('flex', 'flex-col', 'items-center', 'justify-center'); e.target.parentElement.innerHTML = '<span class="text-3xl mb-1">🍔</span><span class="text-xs text-gray-500">Görsel Yok</span>'; }}
                                    />
                                ) : (
                                    <div className="flex flex-col items-center justify-center opacity-50">
                                        <span className="text-3xl mb-1">🍔</span>
                                        <span className="text-xs text-gray-500">Görsel Yok</span>
                                    </div>
                                )}
                                <div className="absolute top-1 right-1 bg-black/80 backdrop-blur-sm text-yellow-400 font-bold px-1.5 py-0.5 rounded text-xs border border-white/10">
                                    {prod.price} ₺
                                </div>
                            </div>
                            <div className="p-2 text-center flex-1 flex flex-col justify-center">
                                <div className="font-bold text-gray-800 dark:text-gray-200 text-sm leading-tight line-clamp-2">{prod.name}</div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* 3. SÜTUN: SEPET (15%) */}
            <div className="w-[15%] bg-gray-50 dark:bg-[#2a2e35] rounded-xl border-l-[3px] border-orange-500 flex flex-col shadow-2xl overflow-hidden">
                <div className="p-3 border-b border-gray-200 dark:border-white/5 bg-gray-100 dark:bg-[#252830] flex flex-col gap-2">
                    <div className="flex justify-between items-center">
                        <h2 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">🛒 Sepetim</h2>
                        <span className="text-orange-600 dark:text-orange-400 font-bold">{cartTotal.toFixed(2)} ₺</span>
                    </div>
                    <button onClick={() => setShowCustomItemModal(true)} className="w-full bg-purple-600 hover:bg-purple-700 text-white text-xs py-2 rounded-lg active:scale-95 transition-transform flex items-center justify-center gap-1 shadow-md shadow-purple-600/30">
                        <span>➕ Özel Ürün</span>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-2 scrollbar-thin">
                    {cart.map((item, index) => (
                        <div key={index} className="flex flex-col bg-white dark:bg-[#1e2126] p-2 rounded-lg border border-gray-200 dark:border-white/5 shadow-md">
                            <div className="flex justify-between items-start cursor-pointer group" onClick={() => setEditingItem({ ...item, index })}>
                                <div className="text-gray-800 dark:text-white font-medium pr-1 group-hover:text-orange-500 transition-colors leading-tight text-[11px] lg:text-xs flex-1">
                                    {item.name}
                                </div>
                                <div className="text-orange-600 dark:text-orange-400 font-bold whitespace-nowrap text-[11px] lg:text-xs">{item.price} ₺</div>
                            </div>
                            {item.note && <div className="text-[10px] text-gray-500 dark:text-gray-400 italic mt-1 line-clamp-1 truncate">"{item.note}"</div>}

                            <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-200 dark:border-white/5">
                                <div className="flex items-center gap-1 bg-gray-100 dark:bg-[#252830] rounded p-0.5">
                                    <button onClick={() => updateQuantity(index, -1)} className="w-5 h-5 lg:w-6 lg:h-6 rounded bg-white dark:bg-[#2a2e35] text-gray-800 dark:text-white hover:bg-red-500/10 active:scale-90 transition-all text-xs font-bold flex items-center justify-center border border-gray-200 dark:border-transparent">-</button>
                                    <span className="text-gray-800 dark:text-white font-bold w-3 lg:w-4 text-center text-xs">{item.quantity}</span>
                                    <button onClick={() => updateQuantity(index, 1)} className="w-5 h-5 lg:w-6 lg:h-6 rounded bg-white dark:bg-[#2a2e35] text-gray-800 dark:text-white hover:bg-green-500/10 active:scale-90 transition-all text-xs font-bold flex items-center justify-center border border-gray-200 dark:border-transparent">+</button>
                                </div>
                                <button onClick={() => removeFromCart(index)} className="w-6 h-6 flex items-center justify-center rounded text-red-500 hover:bg-red-500/20 transition-all text-sm">🗑️</button>
                            </div>
                        </div>
                    ))}
                    {cart.length === 0 && (
                        <div className="h-full flex flex-col items-center justify-center text-gray-500 opacity-50 space-y-2">
                            <span className="text-4xl">🛒</span>
                            <span className="font-medium text-xs text-center px-2">Sepet boş</span>
                        </div>
                    )}
                </div>

                {/* Edit Modal */}
                {editingItem && (
                    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                        <div className="bg-white dark:bg-[#252830] w-full max-w-sm rounded-[32px] p-6 border border-gray-200 dark:border-white/10 shadow-2xl">
                            <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-4">{editingItem.name} - Düzenle</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-gray-500 dark:text-gray-400 text-sm mb-2">Sipariş Notu</label>
                                    <input type="text" className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-3 rounded-xl border border-gray-200 dark:border-white/10 focus:border-orange-500 outline-none transition-all" value={editingItem.note || ''} onChange={e => setEditingItem(prev => ({ ...prev, note: e.target.value }))} autoFocus />
                                </div>
                                <div>
                                    <label className="block text-gray-500 dark:text-gray-400 text-sm mb-2">Ekstra Fiyat (TL)</label>
                                    <input type="number" className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-3 rounded-xl border border-gray-200 dark:border-white/10 focus:border-orange-500 outline-none transition-all" value={editingItem.extraPrice || ''} onChange={e => setEditingItem(prev => ({ ...prev, extraPrice: e.target.value }))} />
                                    <p className="text-xs text-gray-500 mt-2">Bu tutar birim fiyata eklenir.</p>
                                </div>
                            </div>
                            <div className="flex gap-3 mt-6">
                                <button onClick={() => setEditingItem(null)} className="flex-1 py-3 bg-gray-700 rounded-xl text-white font-bold hover:bg-gray-600 active:scale-95 transition-all">İptal</button>
                                <button onClick={() => {
                                    setCart(prev => prev.map((item, idx) => {
                                        if (idx === editingItem.index) {
                                            const extra = parseFloat(editingItem.extraPrice) || 0;
                                            let finalNote = editingItem.note || '';
                                            if (extra > 0) finalNote = finalNote ? `${finalNote} (+${extra} TL)` : `(+${extra} TL)`;
                                            return { ...item, note: finalNote, basePrice: item.basePrice || item.price, price: (item.basePrice || item.price) + extra, extraPrice: extra };
                                        }
                                        return item;
                                    }));
                                    setEditingItem(null);
                                }} className="flex-1 py-3 bg-orange-600 rounded-xl text-white font-bold hover:bg-orange-700 active:scale-95 transition-all">Kaydet</button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="p-2 bg-gray-100 dark:bg-[#252830] border-t border-gray-200 dark:border-white/5 space-y-2">
                    <button
                        onClick={() => handlePaymentClick('cariye_yolla')}
                        className="w-full bg-yellow-600 hover:bg-yellow-700 text-white py-2 lg:py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95 text-xs lg:text-sm shadow-lg shadow-yellow-600/20"
                    >
                        <span className="text-base lg:text-lg">📒</span> CARİYE
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={() => handlePaymentClick('cash')}
                            className={`${confirmState.type === 'cash' && confirmState.step === 1 ? 'bg-green-700 ring-2 ring-green-500/50' : 'bg-green-600 hover:bg-green-700'} text-white py-2 rounded-xl font-bold flex flex-col items-center justify-center transition-all active:scale-95 shadow-lg shadow-green-600/20`}
                        >
                            <span className="text-lg leading-none mb-1">{confirmState.type === 'cash' && confirmState.step === 1 ? '✔' : '💵'}</span>
                            <span className="text-[10px]">NAKİT</span>
                        </button>
                        <button
                            onClick={() => handlePaymentClick('credit_card')}
                            className={`${confirmState.type === 'credit_card' && confirmState.step === 1 ? 'bg-blue-700 ring-2 ring-blue-500/50' : 'bg-blue-600 hover:bg-blue-700'} text-white py-2 rounded-xl font-bold flex flex-col items-center justify-center transition-all active:scale-95 shadow-lg shadow-blue-600/20`}
                        >
                            <span className="text-lg leading-none mb-1">{confirmState.type === 'credit_card' && confirmState.step === 1 ? '✔' : '💳'}</span>
                            <span className="text-[10px]">KART</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* MÜŞTERİ SEÇİMİ (CARİ) POPUP */}
            {showCustomerPopup && (
                <div className="fixed inset-0 bg-black/80 z-[70] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-[#252830] w-full max-w-lg h-[80vh] flex flex-col rounded-[40px] border border-gray-200 dark:border-white/10 shadow-2xl relative overflow-hidden">

                        <div className="p-6 border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-[#1e2126] flex justify-between items-center sticky top-0 z-10">
                            <div>
                                <h3 className="text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                                    <span className="text-2xl">📒</span> Cariye Yolla
                                </h3>
                                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Siparişi yazmak istediğiniz müşteriyi seçin.</p>
                            </div>
                            <button onClick={() => setShowCustomerPopup(false)} className="w-10 h-10 rounded-full bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors flex items-center justify-center text-xl">
                                ✕
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin flex flex-col content-start">
                            {customers.filter(c => !c.isVirtual).length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-gray-500 py-10">
                                    <span className="text-6xl mb-4">👥</span>
                                    <span className="text-lg">Kayıtlı aktif müşteri bulunamadı.</span>
                                    <span className="text-sm text-center px-4 mt-2">Ana ekrandan yeni müşteri açıp siparişi onlara yükleyebilirsiniz.</span>
                                </div>
                            ) : (
                                customers.filter(c => !c.isVirtual).map(cust => (
                                    <button
                                        key={cust.id}
                                        onClick={() => handlePayment('cariye_yolla', cust.id)}
                                        className="w-full p-4 rounded-2xl flex items-center gap-4 transition-all border border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-[#1e2126] text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#32363e] hover:border-orange-500 hover:text-gray-900 dark:hover:text-white group text-left shadow-md"
                                    >
                                        <div className="w-12 h-12 rounded-full bg-white dark:bg-[#2a2e35] flex items-center justify-center text-2xl group-hover:bg-orange-500/10 group-hover:text-orange-500 transition-colors shrink-0 object-cover overflow-hidden border border-gray-100 dark:border-transparent">
                                            {cust.is_english ? '🇬🇧' : '👤'}
                                        </div>
                                        <div className="flex-1 truncate">
                                            <div className="font-bold text-lg truncate">{cust.name}</div>
                                        </div>
                                        <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-[#2a2e35] flex items-center justify-center text-sm group-hover:bg-orange-500 group-hover:text-white shrink-0 font-bold">
                                            ➔
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ÖZEL ÜRÜN MODAL */}
            {showCustomItemModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[80] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-[#252830] w-full max-w-sm flex flex-col rounded-[32px] border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden p-8 animate-scale-in">
                        <h3 className="text-2xl font-black text-gray-800 dark:text-white mb-6 flex items-center gap-3">⭐ Özel Ürün Ekle</h3>
                        <div className="space-y-6">
                            <div>
                                <label className="block text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-widest mb-2 ml-1">Ürün Adı</label>
                                <input type="text" className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-4 rounded-2xl border border-gray-200 dark:border-white/10 focus:border-purple-500 outline-none transition-all text-lg font-bold" placeholder="Örn: Açık Çay, Servis Ücreti" value={customItem.name} onChange={e => setCustomItem(prev => ({ ...prev, name: e.target.value }))} />
                            </div>
                            <div>
                                <label className="block text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-widest mb-2 ml-1">Birim Fiyat (TL)</label>
                                <input type="number" className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-4 rounded-2xl border border-gray-200 dark:border-white/10 focus:border-purple-500 outline-none transition-all text-lg font-bold" placeholder="Örn: 25" value={customItem.price} onChange={e => setCustomItem(prev => ({ ...prev, price: e.target.value }))} />
                            </div>
                        </div>
                        <div className="flex gap-4 mt-8">
                            <button onClick={() => { setShowCustomItemModal(false); setCustomItem({ name: '', price: '' }); }} className="flex-1 py-4 bg-gray-200 dark:bg-gray-700 rounded-2xl text-gray-700 dark:text-white font-bold hover:bg-gray-300 dark:hover:bg-gray-600 active:scale-95 transition-all uppercase tracking-widest text-sm">İptal</button>
                            <button onClick={() => {
                                if (!customItem.name || !customItem.price) return showNotification("Lütfen isim ve fiyat girin", "error");
                                setCart(prev => [...prev, {
                                    product_id: 'custom_' + Date.now(),
                                    name: customItem.name.toUpperCase(),
                                    price: parseFloat(customItem.price),
                                    basePrice: parseFloat(customItem.price),
                                    quantity: 1,
                                    isCustom: true
                                }]);
                                setShowCustomItemModal(false);
                                setCustomItem({ name: '', price: '' });
                            }} className="flex-1 py-4 bg-purple-600 rounded-2xl text-white font-bold hover:bg-purple-700 active:scale-95 transition-all shadow-xl shadow-purple-600/20 uppercase tracking-widest text-sm">Ekle</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default QuickOrder;
