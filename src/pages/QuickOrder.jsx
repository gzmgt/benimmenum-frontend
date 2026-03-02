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

    // Müşteri Seçimi için State
    const [customers, setCustomers] = useState([]);
    const [selectedCustomer, setSelectedCustomer] = useState(null);

    // Edit Modal State
    const [editingItem, setEditingItem] = useState(null);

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
                setCategories(catRes.data);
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

                if (catRes.data.length > 0) setActiveCategory(catRes.data[0].id);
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
        setCart(cart.map((item, i) => {
            if (i === index) {
                return { ...item, quantity: Math.max(1, item.quantity + delta) };
            }
            return item;
        }));
    };

    const handlePaymentClick = (method) => {
        if (!selectedCustomer) {
            alert('Lütfen önce bir müşteri seçiniz!');
            return;
        }

        if (confirmState.type === method && confirmState.step === 1) {
            handlePayment(method);
            setConfirmState({ type: null, step: 0 });
        } else {
            setConfirmState({ type: method, step: 1 });
            setTimeout(() => setConfirmState(prev => prev.type === method ? { type: null, step: 0 } : prev), 3000);
        }
    };

    const handlePayment = async (method) => {
        if (cart.length === 0) return alert('Sepet boş!');
        const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

        try {
            await api.post('/orders', {
                items: cart,
                total_amount: total,
                table_id: selectedCustomer.table_id || 1, // Use customer's table or default to 1
                customer_id: selectedCustomer.id === 'quick_sale' ? null : selectedCustomer.id, // Null for virtual customer
                status: 'completed',
                payment_method: method
            });
            showNotification('✅ Satış Tamamlandı!'); // Replaced alert with showNotification
            setCart([]);

            // Reset to Quick Sale or keep selection? 
            // User might want to do another quick sale.
            // But if it was a specific customer, they are done?
            // Let's reset to Quick Sale if it exists.

            setConfirmState({ type: null, step: 0 });

            // Müşteri listesini yenile
            const custRes = await api.get('/customers/active');
            const quickSaleCustomer = { id: 'quick_sale', name: '⚡ Hızlı Satış', isVirtual: true, table_id: 1 };
            setCustomers([quickSaleCustomer, ...custRes.data]);
            setSelectedCustomer(quickSaleCustomer); // Reset to Quick Sale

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
                <div className={`fixed top - 4 left - 1 / 2 transform - translate - x - 1 / 2 px - 6 py - 3 rounded - xl shadow - 2xl z - 50 text - white font - bold animate - bounce ${notification.type === 'error' ? 'bg-red-600' : 'bg-green-600'} `}>
                    {notification.message}
                </div>
            )}

            {/* SOL PANEL (Kategoriler ve Ürünler) */}
            <div className="flex-1 flex flex-col bg-[#1e2126] rounded-xl overflow-hidden border border-white/5">
                {/* Müşteri Seçimi */}
                <div className="p-4 border-b border-white/5 bg-[#252830]">
                    <h3 className="text-gray-400 text-xs font-bold uppercase mb-2">Müşteri Seçimi</h3>
                    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
                        {customers.length === 0 ? (
                            <span className="text-gray-500 text-sm">Aktif müşteri yok. Ana ekrandan ekleyiniz.</span>
                        ) : (
                            customers.map(cust => (
                                <button
                                    key={cust.id}
                                    onClick={() => setSelectedCustomer(cust)}
                                    className={`px - 4 py - 2 rounded - lg flex items - center gap - 2 transition - all whitespace - nowrap border ${selectedCustomer?.id === cust.id
                                            ? 'bg-orange-500 border-orange-500 text-white shadow-lg'
                                            : 'bg-[#2a2e35] border-white/10 text-gray-300 hover:bg-[#32363e]'
                                        } `}
                                >
                                    <span>{cust.id === 'quick_sale' ? '⚡' : '👤'}</span>
                                    <span className="font-bold">{cust.name}</span>
                                </button>
                            ))
                        )}
                    </div>
                </div>

                {/* Kategoriler */}
                <div className="flex overflow-x-auto p-4 gap-2 border-b border-white/5 scrollbar-thin">
                    {categories.map(cat => (
                        <button
                            key={cat.id}
                            onClick={() => setActiveCategory(cat.id)}
                            className={`px - 4 py - 2 rounded - lg whitespace - nowrap transition - colors ${activeCategory === cat.id
                                    ? 'bg-orange-500 text-white font-bold'
                                    : 'bg-[#2a2e35] text-gray-300 hover:bg-[#32363e]'
                                } `}
                        >
                            {cat.name}
                        </button>
                    ))}
                </div>

                {/* Ürünler Grid */}
                <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 content-start">
                    {filteredProducts.map(prod => (
                        <div
                            key={prod.id}
                            onClick={() => addToCart(prod)}
                            className="bg-[#2a2e35] rounded-xl cursor-pointer hover:bg-[#32363e] active:scale-95 transition-all border border-transparent hover:border-orange-500/50 group overflow-hidden flex flex-col"
                        >
                            {/* Ürün Görseli */}
                            <div className="h-32 w-full bg-[#1e2126] flex items-center justify-center overflow-hidden border-b border-white/5 relative">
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

                                <div className="absolute top-2 right-2 bg-black/70 backdrop-blur-sm text-orange-400 font-bold px-2 py-1 rounded-lg text-sm border border-white/10">
                                    {prod.price} ₺
                                </div>
                            </div>

                            {/* Ürün Detay */}
                            <div className="p-3 text-center flex-1 flex flex-col justify-center">
                                <div className="font-bold text-gray-200 text-sm leading-tight line-clamp-2">{prod.name}</div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Sağ: Sepet ve Ödeme */}
            <div className="w-full md:w-96 bg-[#2a2e35] rounded-xl border-l-4 border-orange-500 flex flex-col">
                <div className="p-4 border-b border-white/5 bg-[#252830]">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                        🛒 Hızlı Satış
                    </h2>
                    {selectedCustomer && (
                        <div className="text-sm text-green-500 font-bold mt-1">
                            Seçili: {selectedCustomer.name}
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    {cart.map((item, index) => (
                        <div key={index} className="flex justify-between items-center bg-[#1e2126] p-3 rounded-lg border border-white/5">
                            <div className="flex-1 cursor-pointer" onClick={() => setEditingItem({ ...item, index })}>
                                <div className="text-white font-medium flex items-center gap-2">
                                    {item.name}
                                    {item.note && <span className="text-[10px] bg-blue-500/20 text-blue-400 px-1 rounded">📝</span>}
                                </div>
                                <div className="text-orange-400 text-sm">{item.price} ₺</div>
                                {item.note && <div className="text-xs text-gray-400 italic">"{item.note}"</div>}
                            </div>
                            <div className="flex items-center gap-3">
                                <button onClick={() => updateQuantity(index, -1)} className="w-8 h-8 rounded-full bg-[#2a2e35] text-white hover:bg-red-500/20">-</button>
                                <span className="text-white font-bold w-4 text-center">{item.quantity}</span>
                                <button onClick={() => updateQuantity(index, 1)} className="w-8 h-8 rounded-full bg-[#2a2e35] text-white hover:bg-green-500/20">+</button>
                                <button onClick={() => removeFromCart(index)} className="text-red-500 ml-2">🗑️</button>
                            </div>
                        </div>
                    ))}
                    {cart.length === 0 && (
                        <div className="text-center text-gray-500 mt-10">Sepetiniz boş</div>
                    )}
                </div>

                {/* Edit Modal / Not ve Fiyat Ekleme */}
                {editingItem && (
                    <div className="fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4">
                        <div className="bg-[#252830] w-full max-w-sm rounded-2xl p-6 border border-white/10 shadow-2xl">
                            <h3 className="text-xl font-bold text-white mb-4">{editingItem.name} - Düzenle</h3>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-gray-400 text-sm mb-2">Sipariş Notu</label>
                                    <input
                                        type="text"
                                        className="w-full bg-[#1a1d21] text-white p-3 rounded-lg border border-white/10 focus:border-orange-500 outline-none"
                                        placeholder="Örn: Bol Soslu"
                                        value={editingItem.note || ''}
                                        onChange={e => setEditingItem(prev => ({ ...prev, note: e.target.value }))}
                                        autoFocus
                                    />
                                </div>
                                <div>
                                    <label className="block text-gray-400 text-sm mb-2">Ekstra Fiyat (TL)</label>
                                    <input
                                        type="number"
                                        className="w-full bg-[#1a1d21] text-white p-3 rounded-lg border border-white/10 focus:border-orange-500 outline-none"
                                        placeholder="0"
                                        value={editingItem.extraPrice || ''}
                                        onChange={e => setEditingItem(prev => ({ ...prev, extraPrice: e.target.value }))}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">Bu tutar birim fiyata eklenir.</p>
                                </div>
                            </div>

                            <div className="flex gap-3 mt-6">
                                <button onClick={() => setEditingItem(null)} className="flex-1 py-3 bg-gray-700 rounded-xl text-white font-bold hover:bg-gray-600">İptal</button>
                                <button onClick={() => {
                                    setCart(prev => prev.map((item, idx) => {
                                        if (idx === editingItem.index) {
                                            const extra = parseFloat(editingItem.extraPrice) || 0;
                                            let finalNote = editingItem.note || '';
                                            if (extra > 0) {
                                                finalNote = finalNote ? `${finalNote} (+${extra} TL)` : `(+${extra} TL)`;
                                            }

                                            return {
                                                ...item,
                                                note: finalNote,
                                                // Base price logic: maintain original base if exists, else use current price as base
                                                basePrice: item.basePrice || item.price,
                                                price: (item.basePrice || item.price) + extra,
                                                extraPrice: extra
                                            };
                                        }
                                        return item;
                                    }));
                                    setEditingItem(null);
                                }} className="flex-1 py-3 bg-orange-600 rounded-xl text-white font-bold hover:bg-orange-700">Kaydet</button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="p-4 bg-[#252830] space-y-4">
                    <div className="flex justify-between items-center text-xl font-bold text-white">
                        <span>Toplam</span>
                        <span>{cartTotal} ₺</span>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <button
                            onClick={() => handlePaymentClick('cash')}
                            className={`${confirmState.type === 'cash' && confirmState.step === 1
                                    ? 'bg-green-700 ring-4 ring-green-500/50'
                                    : 'bg-green-600 hover:bg-green-700'
                                } text - white py - 4 rounded - xl font - bold flex flex - col items - center justify - center transition - all active: scale - 95`}
                        >
                            <span className="text-2xl mb-1">{confirmState.type === 'cash' && confirmState.step === 1 ? '✔' : '💵'}</span>
                            {confirmState.type === 'cash' && confirmState.step === 1 ? 'Onayla' : 'NAKİT'}
                        </button>
                        <button
                            onClick={() => handlePaymentClick('credit_card')}
                            className={`${confirmState.type === 'credit_card' && confirmState.step === 1
                                    ? 'bg-blue-700 ring-4 ring-blue-500/50'
                                    : 'bg-blue-600 hover:bg-blue-700'
                                } text - white py - 4 rounded - xl font - bold flex flex - col items - center justify - center transition - all active: scale - 95`}
                        >
                            <span className="text-2xl mb-1">{confirmState.type === 'credit_card' && confirmState.step === 1 ? '✔' : '💳'}</span>
                            {confirmState.type === 'credit_card' && confirmState.step === 1 ? 'Onayla' : 'KREDİ KARTI'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default QuickOrder;
