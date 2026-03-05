import React, { useState, useEffect, useContext, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';
import { SocketContext } from '../context/SocketContext';

const Home = () => {
    // Default to TableID 1 if not provided (Customer-First View)
    const params = useParams();
    const tableId = params.tableId || "1";

    const navigate = useNavigate();
    const socket = useContext(SocketContext);

    // Genel State
    const [tableInfo, setTableInfo] = useState(null);
    const [availableTables, setAvailableTables] = useState([]); // Store all tables for fallback UI
    const [customers, setCustomers] = useState([]);
    const [isLoading, setIsLoading] = useState(true); // Explicit loading state
    const [selectedCustomer, setSelectedCustomer] = useState(null); // Seçili müşteri (null ise liste görünür)
    const [tab, setTab] = useState('menu'); // 'menu' veya 'history' (seçili müşteri için)

    // Yeni Müşteri State
    const [isAddingCustomer, setIsAddingCustomer] = useState(false);

    // UI State
    const [notification, setNotification] = useState(null);
    // const [confirmStep, setConfirmStep] = useState(0); // Duplicate removed
    const [confirmStep, setConfirmStep] = useState(0);
    const [showCollectModal, setShowCollectModal] = useState(false); // New modal state
    const [collectOrderId, setCollectOrderId] = useState(null); // ID of order to collect

    // Sipariş State
    const [cart, setCart] = useState([]);
    const [customerHistory, setCustomerHistory] = useState([]);
    const [selectedHistoryOrders, setSelectedHistoryOrders] = useState([]);
    const [newCustomerName, setNewCustomerName] = useState('');
    const [isEnglish, setIsEnglish] = useState(false); // New: English customer flag
    const [directoryCustomers, setDirectoryCustomers] = useState([]); // Rehberdeki müşteriler

    // POS/Sipariş State (Seçili müşteri için)
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState(null);

    // Rehberi Yükle


    const loadMenu = () => {
        api.get('/categories').then(res => {
            setCategories(res.data);
            if (res.data.length > 0 && !selectedCategory) setSelectedCategory(res.data[0].id);
        }).catch(err => console.error(err));
        api.get('/products').then(res => setProducts(res.data)).catch(err => console.error(err));
    };

    const loadDirectory = () => {
        api.get('/customers').then(res => setDirectoryCustomers(res.data));
    };

    // --- Müşteri İşlemleri ---
    const handleAddCustomer = async () => {
        if (!newCustomerName.trim()) return;
        try {
            const res = await api.post(`/tables/${tableId}/customers`, {
                name: newCustomerName,
                is_english: isEnglish
            });
            setNewCustomerName('');
            setIsEnglish(false);
            setIsAddingCustomer(false);
            showNotification('✅ Müşteri eklendi ve seçildi');

            // Auto Select
            loadTableData(); // Refresh list background
            const newCustomer = res.data;
            handleSelectCustomer({ ...newCustomer, status: 'active' }); // Ensure it has active status visually if needed

        } catch (error) {
            console.error("Add Customer Error:", error);
            showNotification('❌ Hata oluştu: ' + (error.response?.data?.error || error.message), 'error');
        }
    };

    const handleAddCustomerFromDirectory = async (customer) => {
        try {
            const res = await api.post(`/tables/${tableId}/customers`, {
                name: customer.name,
                permanent_customer_id: customer.id
            });
            setIsAddingCustomer(false);
            setNewCustomerName('');
            showNotification(`✅ ${customer.name} masaya eklendi`);

            // Auto Select
            loadTableData();
            const newCustomer = res.data;
            handleSelectCustomer({ ...newCustomer, status: 'active' });

        } catch (error) {
            showNotification('❌ Hata: ' + error.message, 'error');
        }
    };

    const loadTableData = useCallback(() => {
        setIsLoading(true);

        // Sadece timeout temizlemek için dummy ref veya hiç kullanmayabiliriz
        // Render.com'un uyanması 50 saniye sürebildiği için 5 saniyelik timeout'u kaldırdık.
        api.get('/tables').then(res => {
            // If no tables at all, stop spinner and show empty state (handled in render)
            if (res.data.length === 0) {
                setTableInfo({ empty: true });
                setIsLoading(false);
                return;
            }

            // Loose equality check (==) to handle string/number mismatches
            const table = res.data.find(t => t.id == tableId);

            if (table) {
                setTableInfo(table);
                setIsLoading(false);
            } else {
                // If table ID not found but we have tables, redirect to the first one
                const firstTable = res.data[0];
                console.warn(`Table ${tableId} not found, redirecting to ${firstTable.id}`);

                // Prevent infinite redirect loop if we are already trying to go to the first table
                if (firstTable.id == tableId) {
                    setTableInfo(firstTable); // Force set
                    setIsLoading(false);
                } else {
                    navigate(`/pos/${firstTable.id}`, { replace: true });
                    // Don't setIsLoading(false) here, as navigate will unmount/remount or trigger useEffect
                }
            }
        }).catch(err => {
            console.error("Tables Fetch Error:", err);

            // YENİ: Hata durumunda hemen "Masa Bulunamadı" yerine tekrar dene
            if (!tableInfo) {
                setTimeout(loadTableData, 2000); // 2 saniye sonra dene
                console.warn('Bağlantı bekleniyor... Tekrar deneniyor');
            } else {
                setIsLoading(false); // Stop spinner on error only if we already have data
            }
        });

        if (tableId) {
            api.get(`/tables/${tableId}/customers`).then(res => {
                setCustomers(res.data);
            }).catch(err => console.error(err));
        }
    }, [tableId, navigate]);

    // Rehberi Yükle & Socket Listener
    useEffect(() => {
        loadTableData();
        loadMenu();

        if (socket) {
            socket.on('table_updated', loadTableData);
            socket.on('new_order', (order) => {
                // selectedCustomer stale closure fix: use functional update or ref, 
                // but since we re-subscribe when selectedCustomer changes (added to deps), it's fine.
                if (order.table_id == tableId) { // loose check
                    loadTableData();
                }
                // Note: accessing selectedCustomer here directly might be stale if effect doesn't re-run.
                // We add selectedCustomer to deps below.
            });
        }
        return () => {
            if (socket) {
                socket.off('table_updated', loadTableData);
                socket.off('new_order');
            }
        };
    }, [loadTableData, socket, tableId]); // Correct dependencies

    // History update listener seperated to avoid frequent re-subscription if needed? 
    // Actually, re-subscribing is cheap enough.

    // Özel listener for history updates on specific customer
    useEffect(() => {
        if (!socket || !selectedCustomer) return;

        const handleNewOrder = (order) => {
            if (order.customer_id === selectedCustomer.id) {
                loadCustomerHistory(selectedCustomer.id);
            }
        };
        socket.on('new_order', handleNewOrder);
        socket.on('order_updated', () => loadCustomerHistory(selectedCustomer.id));

        return () => {
            socket.off('new_order', handleNewOrder);
            socket.off('order_updated');
        };
    }, [selectedCustomer]);

    useEffect(() => {
        if (isAddingCustomer) {
            loadDirectory();
        }
    }, [isAddingCustomer]);

    const handleSelectCustomer = (customer) => {
        setSelectedCustomer(customer);
        setCart([]);
        setTab('menu');
        loadCustomerHistory(customer.id);
    };

    const loadCustomerHistory = (customerId) => {
        api.get(`/customers/${customerId}/orders`).then(res => {
            setCustomerHistory(res.data);
        });
    };

    const handleDeleteCustomer = async (e, customerId) => {
        e.stopPropagation();
        if (!window.confirm("Müşteri masadan ayrıldı mı? (Hesap kapatılacak/Arşivlenecek)")) return;
        try {
            await api.delete(`/tables/${tableId}/customers/${customerId}`);
            showNotification('👋 Müşteri ayrıldı');
            loadTableData();
            if (selectedCustomer && selectedCustomer.id === customerId) {
                setSelectedCustomer(null);
            }
        } catch (error) {
            showNotification('❌ Hata', 'error');
        }
    };

    // YENİ: Müşteriyi Uzaktaki Listesine Taşı (Açık Hesap Kapat)
    const handleMoveToRemote = async (e, customerId) => {
        e.stopPropagation();
        // Onay kaldırıldı (Kullanıcı isteği)
        try {
            await api.put(`/tables/${tableId}/customers/${customerId}/move-remote`);
            showNotification('🚚 Müşteri uzaktaki listesine taşındı');
            loadTableData();
            if (selectedCustomer && selectedCustomer.id === customerId) {
                setSelectedCustomer(null);
            }
        } catch (error) {
            showNotification('❌ Hata: ' + error.message, 'error');
        }
    };

    // Not Düzenleme State
    const [editingItem, setEditingItem] = useState(null);

    // --- Sepet ve Sipariş İşlemleri ---
    const addToCart = (product) => {
        setCart(prev => {
            // Not özelliği için aynı ürünü farklı kalem olarak eklemek isteyebiliriz. 
            // Ancak şimdilik varsayılan davranış: Aynı ürün varsa miktar artır (Note yoksa).
            // Basitlik için: Her tıklama yeni bir satır eklesin mi? Hayır, karmaşa olur.
            // ID eşleşiyorsa miktar artır, FAKAT not varsa? 
            // En temizi: Sepette ID ile değil, Unique bir ID ile takip etmek.

            const existingIndex = prev.findIndex(item => item.product_id === product.id && !item.note); // Sadece notsuz olanı birleştir

            if (existingIndex !== -1) {
                const newCart = [...prev];
                newCart[existingIndex].quantity += 1;
                return newCart;
            }
            return [...prev, { product_id: product.id, name: product.name, price: product.price, basePrice: product.price, quantity: 1 }];
        });
    };

    const removeFromCart = (indexToRemove) => {
        setCart(prev => prev.filter((_, idx) => idx !== indexToRemove));
    };

    const handleOrderClick = () => {
        if (confirmStep === 0) {
            setConfirmStep(1);
            setTimeout(() => setConfirmStep(0), 3000);
        } else {
            submitOrder();
            setConfirmStep(0);
        }
    };

    const submitOrder = async () => {
        if (cart.length === 0) return;
        const total_amount = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

        try {
            await api.post('/orders', {
                items: cart.map(item => ({
                    product_id: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? null : item.product_id,
                    custom_name: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? item.name : null,
                    name: item.name,
                    price: item.price,
                    quantity: item.quantity
                })),
                total_amount,
                table_id: tableId,
                customer_id: selectedCustomer.id,
                status: tableInfo?.section === 'Cari' ? 'cari' : 'pending' // Cari hesaplar için özel durum
            });
            setCart([]);
            showNotification(`✅ Sipariş ${selectedCustomer.name} için oluşturuldu!`);
            loadCustomerHistory(selectedCustomer.id);
        } catch (error) {
            console.error(error);
            showNotification('❌ Hata oluştu.', 'error');
        }
    };

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 5000); // 3s -> 5s: Kullanıcının okuması için süre artırıldı
    };

    const handlePrintOrder = async (orderId) => {
        try {
            await api.post(`/orders/${orderId}/print`);
            showNotification('🖨️ Fiş yazdırılıyor...');
        } catch (error) {
            console.error("Print Error:", error);
            showNotification('❌ Yazıcı Hatası', 'error');
        }
    };

    // --- Veresiye Logic ---
    const handleSubmitVeresiye = async () => {
        if (cart.length === 0) return;
        if (cart.length === 0) return;
        // Onay kaldırıldı
        // if (!window.confirm("Siparişi VERESİYE olarak girmek istiyor musunuz?")) return;

        const total_amount = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

        try {
            // 1. Önce siparişi mevcut masa üzerine 'pending' olarak oluştur (Böylece mutfak fişi çıkar vs.)
            const res = await api.post('/orders', {
                items: cart.map(item => ({
                    product_id: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? null : item.product_id,
                    custom_name: typeof item.product_id === 'string' && item.product_id.startsWith('custom_') ? item.name : null,
                    name: item.name,
                    price: item.price,
                    quantity: item.quantity
                })),
                total_amount,
                table_id: tableId, // Mevcut masa
                customer_id: selectedCustomer ? selectedCustomer.id : null,
                status: 'pending'
            });

            const newOrderId = res.data.orderId;

            // 2. Siparişi hemen Veresiye'ye çevir (Masa boşalır)
            await api.post('/orders/mark-veresiye', { order_id: newOrderId });

            setCart([]);
            // setShowVeresiyeModal(false); // Modal artık yok
            showNotification(`✅ Cariye Ekle olarak kaydedildi!`);

            // Eğer sipariş verildikten sonra masa boşalıyorsa (backend yapıyor),
            // Bizim de UI'da bir şey yapmamız gerekir mi?
            // Socket 'table_updated' gönderecek, Home.jsx dinliyor mu?
            // Home.jsx -> socket.on('table_updated') -> fetchTableInfo.
            // Evet, masa boşaldığı için Home ekranı kapanabilir veya "Boş" statüsüne dönebilir.
            // Ama kullanıcı hala "/pos/X" sayfasında. Masa boşalınca ne olur?
            // Masa boşalınca "Müşteri Seçimi" ekranına dönebiliriz.
            navigate('/');
        } catch (error) {
            console.error(error);
            showNotification('❌ Cari İşlem hatası', 'error');
        }
    };

    const handleCollectClick = (orderId) => {
        setCollectOrderId(orderId);
        setShowCollectModal(true);
    };

    const handleConfirmCollect = async (method) => {
        if (!collectOrderId) return;
        try {
            await api.post(`/orders/${collectOrderId}/collect-veresiye`, { payment_method: method });
            showNotification(`✅ Tahsil edildi (${method === 'cash' ? 'Nakit' : 'Kart'})`);
            setShowCollectModal(false);
            setCollectOrderId(null);
        } catch (error) {
            console.error(error);
            showNotification('❌ Hata oluştu', 'error');
        }
    };

    const handleToggleHistoryOrder = (orderId) => {
        setSelectedHistoryOrders(prev =>
            prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]
        );
    };

    const handleBulkPrint = async () => {
        if (selectedHistoryOrders.length === 0) return;
        try {
            await api.post('/orders/print-bulk', { order_ids: selectedHistoryOrders });
            showNotification(`🖨️ ${selectedHistoryOrders.length} sipariş yazdırılıyor...`);
            setSelectedHistoryOrders([]); // Seçimi temizle
        } catch (error) {
            console.error("Bulk Print Error:", error);
            showNotification('❌ Hata oluştu', 'error');
        }
    };

    const filteredProducts = selectedCategory
        ? products.filter(p => p.category_id === selectedCategory)
        : products;

    // --- RENDER ---
    if (isLoading) return (
        <div className="flex flex-col items-center justify-center h-screen bg-[#1a1d21] text-white gap-4">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-orange-500"></div>
            <p className="text-gray-400">Yükleniyor...</p>
            <button onClick={() => window.location.reload()} className="text-sm underline text-gray-500 hover:text-white">Sayfayı Yenile</button>
        </div>
    );

    if (!tableInfo && tableId) return (
        <div className="flex flex-col items-center justify-center h-screen bg-[#1a1d21] text-white">
            <h2 className="text-xl font-bold text-red-500 mb-2">Masa Bulunamadı</h2>
            <p className="text-gray-400 mb-4">İstenilen masa ({tableId}) mevcut değil veya silinmiş.</p>
            <button onClick={loadTableData} className="bg-orange-600 px-6 py-2 rounded-xl text-white font-bold">Tekrar Dene</button>
        </div>
    );


    // 1. Müşteri Listesi Görünümü
    if (!selectedCustomer) {
        // Sadece Active müşterileri göster (Remote'lar kendi sayfasında)
        const activeCustomers = customers.filter(c => c.status === 'active');

        return (
            <div className="h-full w-full flex flex-col relative overflow-hidden bg-gray-50 dark:bg-[#1a1d21] transition-colors duration-300">
                {notification && (
                    <div className="fixed top-4 left-1/2 transform -translate-x-1/2 bg-green-600 text-white px-6 py-3 rounded-xl z-50 animate-bounce font-bold shadow-lg">
                        {notification.message}
                    </div>
                )}

                <div className="bg-white dark:bg-[#1e2126] p-4 lg:p-6 border-b border-gray-200 dark:border-white/5 flex justify-between items-center shadow-sm dark:shadow-md z-10 sticky top-0 transition-colors duration-300">
                    <div className="flex items-center gap-4">
                        <h1 className="text-2xl lg:text-3xl font-bold text-gray-800 dark:text-white border-l-4 border-orange-500 pl-4 uppercase">Müşteriler</h1>
                    </div>
                    <div>
                        <button
                            onClick={() => setIsAddingCustomer(true)}
                            className="bg-orange-600 hover:bg-orange-700 text-white px-6 py-3 rounded-xl font-bold transition-colors shadow-lg flex items-center gap-2"
                        >
                            <span>+</span> Yeni Müşteri Ekle
                        </button>
                    </div>
                </div>

                <div className="flex-1 p-4 lg:p-8 overflow-y-auto space-y-6 lg:space-y-10">
                    {/* AKTİF MÜŞTERİLER */}
                    <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 xxl:grid-cols-10 gap-3">
                        {activeCustomers.map(customer => (
                            <div
                                key={customer.id}
                                onClick={() => handleSelectCustomer(customer)}
                                className="aspect-square bg-white dark:bg-[#2a2e35] rounded-xl border border-gray-200 dark:border-transparent hover:border-orange-500 shadow-sm dark:shadow-md cursor-pointer relative group flex flex-col items-center justify-center transition-all active:scale-95"
                            >
                                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white font-bold text-base shadow-lg mb-1">
                                    {customer.name.charAt(0).toUpperCase()}
                                </div>
                                <h3 className="text-[11px] font-bold text-gray-700 dark:text-white text-center px-1 truncate w-full">{customer.name}</h3>
                                <div className="text-[9px] text-green-600 dark:text-green-500 font-black mt-0.5 uppercase tracking-tighter">AÇIK HESAP</div>

                                {/* Hover Actions */}
                                <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-2">
                                    <button
                                        onClick={(e) => handleDeleteCustomer(e, customer.id)}
                                        className="bg-red-500 text-white w-8 h-8 rounded-full flex items-center justify-center hover:bg-red-600 shadow-lg"
                                        title="Sil / Ayrıldı"
                                    >
                                        🗑️
                                    </button>
                                    <button
                                        onClick={(e) => handleMoveToRemote(e, customer.id)}
                                        className="bg-purple-500 text-white w-8 h-8 rounded-full flex items-center justify-center hover:bg-purple-600 shadow-lg"
                                        title="Açık Hesap Olarak Kapat ve Taşı"
                                    >
                                        📦
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>


                </div>

                <div className={`fixed inset-y-0 right-0 w-96 bg-[#252830] shadow-2xl transform transition-transform duration-300 z-50 border-l border-white/10 flex flex-col ${isAddingCustomer ? 'translate-x-0' : 'translate-x-full'}`}>
                    <div className="p-6 flex-1 flex flex-col overflow-hidden">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-bold text-white">Müşteri Seçimi</h2>
                            <button onClick={() => setIsAddingCustomer(false)} className="text-gray-400 hover:text-white text-2xl">&times;</button>
                        </div>

                        {/* Arama Input (Form for easy mobile keyboard submit) */}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (newCustomerName.trim() && !directoryCustomers.some(c => c.name.toLowerCase() === newCustomerName.trim().toLowerCase())) {
                                    handleAddCustomer();
                                }
                            }}
                            className="mb-4"
                        >
                            <input
                                autoFocus={isAddingCustomer} // Focus when opened
                                type="text"
                                value={newCustomerName}
                                onChange={e => setNewCustomerName(e.target.value)}
                                placeholder="İsim ara veya yeni yaz... (Enter ile ekle)"
                                className="w-full bg-[#1a1d21] text-white p-4 rounded-xl border border-white/20 focus:border-orange-500 outline-none text-xl placeholder-gray-600"
                            />
                        </form>

                        {/* İngiliz Müşteri Seçeneği */}
                        <div className="mb-4 flex items-center gap-3 bg-[#1a1d21] p-3 rounded-xl border border-white/5">
                            <input
                                type="checkbox"
                                id="isEnglish"
                                checked={isEnglish}
                                onChange={e => setIsEnglish(e.target.checked)}
                                className="w-5 h-5 accent-orange-500 rounded"
                            />
                            <label htmlFor="isEnglish" className="text-gray-300 font-bold cursor-pointer">
                                🇬🇧 İngiliz Müşteri (Pound Çevirisi Yap)
                            </label>
                        </div>


                        {/* Liste */}
                        <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                            {/* 1. Yeni Ekle Seçeneği (Eğer tam eşleşme yoksa) */}
                            {newCustomerName.trim() && !directoryCustomers.some(c => c.name.toLowerCase() === newCustomerName.trim().toLowerCase()) && (
                                <button
                                    onClick={handleAddCustomer}
                                    className="w-full text-left p-4 bg-orange-600/10 hover:bg-orange-600/20 border border-orange-500/30 rounded-xl flex items-center gap-3 group transition-colors"
                                >
                                    <div className="border-2 border-dashed border-gray-600 w-20 h-20 rounded-2xl flex flex-col items-center justify-center group-hover:border-orange-500 transition-colors bg-[#252830]">
                                        <div className="w-8 h-8 rounded-lg bg-orange-600 flex items-center justify-center text-white font-bold text-base">+</div>
                                    </div>
                                    <div>
                                        <div className="font-bold text-orange-400 group-hover:text-orange-300">Yeni Ekle: "{newCustomerName}"</div>
                                        <div className="text-xs text-gray-500">Rehbere kaydedilecek</div>
                                    </div>
                                </button>
                            )}

                            {/* 2. Filtrelenmiş Liste */}
                            {directoryCustomers
                                .filter(c => c.name.toLowerCase().includes(newCustomerName.toLowerCase()))
                                .map(cust => (
                                    <button
                                        key={cust.id}
                                        onClick={() => handleAddCustomerFromDirectory(cust)}
                                        className="w-full text-left p-3 bg-[#2a2e35] hover:bg-[#32363e] rounded-xl flex items-center justify-between border border-white/5 transition-all group"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center text-2xl">
                                                {cust.status === 'active' ? '🟢' : '👤'}
                                            </div>
                                            <div>
                                                <div className="font-bold text-white group-hover:text-orange-400 transition-colors">{cust.name}</div>
                                                <div className="text-xs text-gray-500 flex gap-2">
                                                    {cust.status === 'active' ? (
                                                        <span className="text-green-500">Şu an masada</span>
                                                    ) : (
                                                        <span>Son: {cust.last_visit ? new Date(cust.last_visit).toLocaleDateString('tr-TR') : 'Yeni'}</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        {cust.status !== 'active' && (
                                            <div className="opacity-0 group-hover:opacity-100 bg-blue-600 text-white text-xs px-3 py-1.5 rounded-lg font-bold">
                                                SEÇ
                                            </div>
                                        )}
                                    </button>
                                ))}
                        </div>
                    </div>
                </div>
                {isAddingCustomer && <div className="fixed inset-0 bg-black/50 z-40" onClick={() => setIsAddingCustomer(false)}></div>}
            </div>
        );
    }

    // 2. Müşteri Sipariş Ekranı (POS) - YENİDEN TASARLANDI (Flex Fix)
    // Parent height fixed to calc(100vh - 4rem) roughly to account for header/padding
    return (
        <div className="flex flex-row h-[calc(100vh-6rem)] w-full gap-4 overflow-hidden relative">
            {notification && (
                <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl z-50 text-white font-bold animate-bounce ${notification.type === 'error' ? 'bg-red-600' : 'bg-green-600'}`}>
                    {notification.message}
                </div>
            )}

            {/* SOL PANEL (Menü ve Geçmiş) */}
            <div className="flex-1 flex flex-col h-full bg-[#1e2126] rounded-xl border border-white/5 shadow-xl overflow-hidden">
                {/* HEADER */}
                <header className="bg-white dark:bg-[#1a1d21] border-b border-gray-200 dark:border-white/5 p-4 sticky top-0 z-40 backdrop-blur-md bg-opacity-90">
                    <div className="max-w-[1600px] mx-auto flex justify-between items-center">
                        <div className="flex items-center gap-4">
                            <button onClick={() => navigate('/')} className="w-12 h-12 flex items-center justify-center rounded-2xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 transition-colors text-2xl">
                                👈
                            </button>
                            <div>
                                <h1 className="text-2xl font-black text-gray-800 dark:text-white uppercase tracking-tight">{selectedCustomer.name}</h1>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className={`w-2 h-2 rounded-full ${tableInfo?.status === 'occupied' ? 'bg-orange-500' : 'bg-green-500'}`}></span>
                                    <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{tableInfo?.name}</span>
                                </div>
                            </div>
                        </div>
                        {/* View Switcher */}
                        <div className="flex gap-2 p-1 bg-gray-100 dark:bg-black/20 rounded-2xl border border-gray-200 dark:border-white/5">
                            <button
                                onClick={() => setTab('menu')}
                                className={`px-8 py-3 rounded-xl font-black text-sm uppercase tracking-widest transition-all ${tab === 'menu' ? 'bg-orange-500 text-white shadow-lg' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                            >
                                Menü
                            </button>
                            <button
                                onClick={() => setTab('history')}
                                className={`px-8 py-3 rounded-xl font-black text-sm uppercase tracking-widest transition-all ${tab === 'history' ? 'bg-orange-500 text-white shadow-lg' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                            >
                                Geçmiş ({customerHistory.length})
                            </button>
                        </div>
                    </div>
                </header>

                {/* Content */}
                {tab === 'menu' ? (
                    <>
                        {/* Kategori ve Ürün Alanı */}
                        {/* 3-Column POS Layout */}
                        <div className="flex-1 flex overflow-hidden">
                            {/* 1. KATEGORİLER (SOL) */}
                            <div className="w-[20%] bg-white dark:bg-[#1e2126] border-r border-gray-200 dark:border-white/5 flex flex-col">
                                <div className="p-4 border-b border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-[#252830]">
                                    <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">Kategoriler</h3>
                                </div>
                                <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                                    <button
                                        onClick={() => setSelectedCategory(null)}
                                        className={`w-full py-4 rounded-2xl text-center font-black text-xs transition-all shadow-sm ${!selectedCategory ? 'bg-orange-500 text-white shadow-orange-500/30' : 'bg-gray-50 dark:bg-[#2a2e35] text-gray-500 dark:text-gray-400 hover:bg-orange-500/10'}`}
                                    >
                                        HEPSİ
                                    </button>
                                    {categories.map(cat => (
                                        <button
                                            key={cat.id}
                                            onClick={() => setSelectedCategory(cat.id)}
                                            className={`w-full py-5 rounded-2xl text-center font-black text-xs transition-all shadow-sm flex flex-col items-center gap-2 group ${selectedCategory === cat.id ? 'bg-orange-500 text-white shadow-orange-500/30' : 'bg-gray-50 dark:bg-[#2a2e35] text-gray-500 dark:text-gray-400 hover:bg-orange-500/10'}`}
                                        >
                                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/10 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
                                                {cat.image_url ? (
                                                    <img src={cat.image_url} alt={cat.name} className="w-full h-full object-cover" />
                                                ) : (
                                                    <span>{cat.id === 1 ? '🍔' : cat.id === 2 ? '🍕' : cat.id === 3 ? '🥗' : cat.id === 4 ? '🍰' : '🍽️'}</span>
                                                )}
                                            </div>
                                            <span className="leading-tight px-1">{cat.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 2. ÜRÜNLER (ORTA) */}
                            <div className="flex-1 bg-gray-100 dark:bg-[#1a1d21] overflow-y-auto p-6 custom-scrollbar content-start grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {filteredProducts.map(product => (
                                    <div
                                        key={product.id}
                                        onClick={() => addToCart(product)}
                                        className="bg-white dark:bg-[#2a2e35] rounded-3xl p-4 cursor-pointer hover:bg-gray-100 dark:hover:bg-[#32363e] active:scale-95 transition-all text-center border border-gray-100 dark:border-white/5 hover:border-orange-500/50 relative overflow-hidden group shadow-lg h-fit"
                                    >
                                        <div className="w-full aspect-square bg-gray-100 dark:bg-[#1e2126] rounded-2xl mb-4 flex items-center justify-center text-5xl group-hover:scale-110 transition-transform overflow-hidden relative border border-gray-200 dark:border-white/5">
                                            {product.image_url ? (
                                                <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                                            ) : (
                                                <span>🍽️</span>
                                            )}
                                        </div>
                                        <h3 className="font-black text-gray-800 dark:text-gray-200 text-base leading-tight truncate uppercase">{product.name}</h3>
                                        <div className="mt-3 flex items-center justify-center">
                                            <span className="bg-orange-500/10 text-orange-600 dark:text-orange-500 px-4 py-1.5 rounded-full font-black text-lg">{product.price} ₺</span>
                                        </div>
                                    </div>
                                ))}
                                {filteredProducts.length === 0 && (
                                    <div className="col-span-full text-center py-32 text-gray-500 bg-white dark:bg-[#1e2126] rounded-[40px] border border-gray-200 dark:border-white/5 shadow-inner">
                                        <span className="text-6xl block mb-4 opacity-20">🍽️</span>
                                        <p className="font-black uppercase tracking-widest opacity-40">Bu kategoride ürün bulunmamaktadır.</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Tahsilat Modalı */}
                        {showCollectModal && (
                            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                                <div className="bg-[#1a1d21] rounded-2xl w-full max-w-sm border border-white/10 shadow-2xl animate-scale-in overflow-hidden">
                                    <div className="p-6 text-center">
                                        <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
                                            💸
                                        </div>
                                        <h3 className="text-2xl font-bold text-white mb-2">Tahsilat Yöntemi</h3>
                                        <p className="text-gray-400 mb-6">Bu cari hesap borcu nasıl ödendi?</p>

                                        <div className="grid grid-cols-2 gap-4 mb-4">
                                            <button
                                                onClick={() => handleConfirmCollect('cash')}
                                                className="bg-green-600 hover:bg-green-700 text-white p-6 rounded-2xl font-bold text-2xl flex flex-col items-center gap-3 transition-transform active:scale-95 shadow-xl"
                                            >
                                                <span className="text-4xl">💵</span> Nakit
                                            </button>
                                            <button
                                                onClick={() => handleConfirmCollect('credit_card')}
                                                className="bg-blue-600 hover:bg-blue-700 text-white p-6 rounded-2xl font-bold text-2xl flex flex-col items-center gap-3 transition-transform active:scale-95 shadow-xl"
                                            >
                                                <span className="text-4xl">💳</span> Kart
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
                    </>
                ) : (
                    /* GEÇMİŞ */
                    <div className="p-8 overflow-y-auto flex-1 text-gray-800 dark:text-white bg-white dark:bg-[#1a1d21] rounded-3xl border border-gray-200 dark:border-white/5">

                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-bold">Sipariş Geçmişi</h2>
                            {customerHistory.length > 0 && (
                                <div className="flex gap-3">
                                    <button
                                        onClick={() => {
                                            if (selectedHistoryOrders.length === customerHistory.length) setSelectedHistoryOrders([]);
                                            else setSelectedHistoryOrders(customerHistory.map(o => o.order_id));
                                        }}
                                        className="text-sm bg-gray-700 hover:bg-gray-600 px-4 py-2 rounded-lg transition-colors"
                                    >
                                        {selectedHistoryOrders.length === customerHistory.length ? 'Seçimi Kaldır' : 'Tümünü Seç'}
                                    </button>
                                    {selectedHistoryOrders.length > 0 && (
                                        <button
                                            onClick={handleBulkPrint}
                                            className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-lg font-bold transition-colors flex items-center gap-2"
                                        >
                                            <span>🖨️</span> ({selectedHistoryOrders.length}) Yazdır
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {customerHistory.length === 0 ? (
                            <div className="text-gray-500 text-center py-20 bg-[#1e2126] rounded-2xl border border-white/5">
                                <span className="text-4xl block mb-2">📜</span>
                                Henüz onaylanmış sipariş yok.
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {customerHistory.map(order => (
                                    <div
                                        key={order.order_id}
                                        className={`bg-[#2a2e35] p-6 rounded-2xl border transition-all shadow-md ${selectedHistoryOrders.includes(order.order_id) ? 'border-orange-500 bg-[#322a25]' : 'border-white/5'}`}
                                        onClick={() => handleToggleHistoryOrder(order.order_id)}
                                    >
                                        <div className="flex justify-between items-center mb-4 border-b border-white/5 pb-2">
                                            <div className="flex items-center gap-4">
                                                <div className={`w-6 h-6 rounded border flex items-center justify-center transition-colors ${selectedHistoryOrders.includes(order.order_id) ? 'bg-orange-500 border-orange-500' : 'border-gray-500'}`}>
                                                    {selectedHistoryOrders.includes(order.order_id) && <span className="text-white text-xs">✓</span>}
                                                </div>
                                                <div>
                                                    <div className="text-gray-400 text-sm mb-1">Sipariş #{order.order_id} • {new Date(order.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</div>
                                                    <div className="flex gap-2 items-center">
                                                        <span className={`text-xs font-bold px-2 py-0.5 rounded ${order.status === 'completed' ? 'bg-green-500/20 text-green-500' : (order.status === 'cari' ? 'bg-red-500/20 text-red-500' : 'bg-yellow-500/20 text-yellow-500')}`}>
                                                            {order.status === 'completed' ? 'ÖDENDİ' : (order.status === 'cari' ? 'VERESİYE (BORÇ)' : 'BEKLİYOR')}
                                                        </span>

                                                        {order.status === 'cari' && (
                                                            <button
                                                                onClick={(e) => { e.stopPropagation(); handleCollectClick(order.order_id); }}
                                                                className="text-xs bg-green-600 hover:bg-green-700 text-white px-2 py-0.5 rounded font-bold transition-colors ml-2"
                                                            >
                                                                Tahsil Et
                                                            </button>
                                                        )}

                                                        {order.payment_method && (
                                                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-400">
                                                                {order.payment_method === 'cash' ? 'NAKİT' : 'KREDİ KARTI'}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className='flex items-center gap-3'>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handlePrintOrder(order.order_id); }}
                                                    className="bg-gray-700 hover:bg-gray-600 text-white p-2 rounded-lg transition-colors border border-white/10"
                                                    title="Fiş Yazdır"
                                                >
                                                    🖨️
                                                </button>
                                                <span className="text-orange-500 font-bold text-lg">{order.total_amount} ₺</span>
                                            </div>
                                        </div>
                                        <div className="space-y-2 pl-10">
                                            {order.items.map((item, i) => (
                                                <div key={i} className="flex justify-between items-center hover:bg-gray-100 dark:hover:bg-white/5 p-2 rounded transition-colors">
                                                    <div className="flex flex-col">
                                                        <span className="text-gray-800 dark:text-gray-200">{item.name} <span className="text-gray-500 text-sm">x{item.quantity}</span></span>
                                                        {item.note && <span className="text-xs text-orange-600 dark:text-orange-400 italic font-bold">📝 {item.note}</span>}
                                                    </div>
                                                    <span className="text-gray-600 dark:text-gray-300 font-bold">{item.quantity * item.price} ₺</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )
                }
            </div >

            {/* SAĞ PANEL (SEPET) - Sabit Genişlik (w-96) */}
            < div className="w-96 shrink-0 bg-white dark:bg-[#2a2e35] rounded-[32px] border border-gray-200 dark:border-white/5 shadow-2xl flex flex-col z-30 overflow-hidden" >
                <div className="p-6 border-b border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-[#252830]">
                    <h2 className="text-2xl font-black text-gray-800 dark:text-white flex items-center gap-3"><span>🛒</span> Sipariş Özeti</h2>
                    <div className="text-sm text-gray-500 dark:text-gray-400 mt-2 flex justify-between font-bold">
                        <span>{selectedCustomer.name}</span>
                        <span className="bg-orange-500/10 text-orange-600 dark:text-orange-400 px-2 py-0.5 rounded-lg">{tab === 'menu' ? 'YENİ SİPARİŞ' : 'GÖRÜNTÜLEME'}</span>
                    </div>
                    {tab === 'menu' && (
                        <button
                            onClick={() => {
                                const name = window.prompt("Özel Ürün Adı:");
                                const price = window.prompt("Fiyat (TL):");
                                if (name && price) {
                                    addToCart({
                                        id: `custom_${Date.now()}`,
                                        name: name,
                                        price: parseFloat(price) || 0
                                    });
                                }
                            }}
                            className="w-full mt-4 py-3 bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 rounded-xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95"
                        >
                            <span>✨</span> Özel Ürün Ekle
                        </button>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50 dark:bg-[#2a2e35]">
                    {cart.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500 opacity-60">
                            <span className="text-6xl mb-4">🛒</span>
                            <p className="text-lg font-medium">Sepet boş</p>
                        </div>
                    ) : (
                        cart.map((item, idx) => (
                            <div key={idx} className="flex justify-between items-center p-4 bg-white dark:bg-[#1e2126] rounded-2xl border border-gray-200 dark:border-white/5 shadow-sm hover:border-gray-300 dark:hover:border-white/10 transition-colors group">
                                <div className="flex-1 cursor-pointer" onClick={() => setEditingItem({ ...item, idx })}>
                                    <div className="font-bold text-gray-800 dark:text-white flex items-center gap-2">
                                        {item.name}
                                        {item.note && <span className="text-xs bg-blue-500/10 text-blue-600 dark:text-blue-400 px-1 rounded">📝</span>}
                                    </div>
                                    <div className="text-orange-600 dark:text-orange-400 text-sm font-bold">{item.price} ₺</div>
                                    {item.note && <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 italic">"{item.note}"</div>}
                                </div>
                                <div className="flex items-center gap-3 bg-gray-100 dark:bg-[#2a2e35] p-1 rounded-xl">
                                    <button onClick={() => item.quantity > 1 ? setCart(prev => prev.map((i, index) => index === idx ? { ...i, quantity: i.quantity - 1 } : i)) : removeFromCart(idx)} className="w-8 h-8 flex items-center justify-center rounded-lg bg-white dark:bg-[#32363e] text-gray-700 dark:text-white hover:bg-red-500/20 border border-gray-200 dark:border-transparent">-</button>
                                    <span className="font-bold text-gray-800 dark:text-white w-6 text-center">{item.quantity}</span>
                                    <button onClick={() => setCart(prev => prev.map((i, index) => index === idx ? { ...i, quantity: i.quantity + 1 } : i))} className="w-8 h-8 flex items-center justify-center rounded-lg bg-white dark:bg-[#32363e] text-gray-700 dark:text-white hover:bg-green-500/20 border border-gray-200 dark:border-transparent">+</button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Edit Modal */}
                {
                    editingItem && (
                        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                            <div className="bg-white dark:bg-[#252830] w-full max-w-sm rounded-[32px] p-8 border border-gray-200 dark:border-white/10 shadow-2xl">
                                <h3 className="text-2xl font-black text-gray-800 dark:text-white mb-6 uppercase tracking-tight">{editingItem.name}</h3>
                                <div className="space-y-6">
                                    <div>
                                        <label className="block text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-widest mb-2 ml-1">Sipariş Notu</label>
                                        <input
                                            type="text"
                                            className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-4 rounded-2xl border border-gray-200 dark:border-white/10 focus:border-orange-500 outline-none font-bold"
                                            placeholder="Örn: Bol Soslu"
                                            value={editingItem.note || ''}
                                            onChange={e => setEditingItem(prev => ({ ...prev, note: e.target.value }))}
                                            autoFocus
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-widest mb-2 ml-1">Ekstra Fiyat (TL)</label>
                                        <input
                                            type="number"
                                            className="w-full bg-gray-100 dark:bg-[#1a1d21] text-gray-800 dark:text-white p-4 rounded-2xl border border-gray-200 dark:border-white/10 focus:border-orange-500 outline-none font-bold"
                                            placeholder="0"
                                            value={editingItem.extraPrice || ''}
                                            onChange={e => setEditingItem(prev => ({ ...prev, extraPrice: e.target.value }))}
                                        />
                                        <p className="text-xs text-gray-500 mt-2">Bu tutar birim fiyata eklenir.</p>
                                    </div>
                                </div>
                                <div className="flex gap-4 mt-10">
                                    <button onClick={() => setEditingItem(null)} className="flex-1 py-4 bg-gray-200 dark:bg-gray-700 rounded-2xl text-gray-700 dark:text-white font-black uppercase tracking-widest text-sm hover:bg-gray-300 dark:hover:bg-gray-600 transition-all">İptal</button>
                                    <button onClick={() => {
                                        setCart(prev => prev.map((item, index) => {
                                            if (index === editingItem.idx) {
                                                const extra = parseFloat(editingItem.extraPrice) || 0;
                                                let finalNote = editingItem.note || '';
                                                if (extra > 0) {
                                                    finalNote = finalNote ? `${finalNote} (+${extra} TL)` : `(+${extra} TL)`;
                                                }
                                                return {
                                                    ...item,
                                                    note: finalNote,
                                                    price: (item.basePrice || item.price) + extra,
                                                    basePrice: item.basePrice || item.price,
                                                    extraPrice: extra
                                                };
                                            }
                                            return item;
                                        }));
                                        setEditingItem(null);
                                    }} className="flex-1 py-4 bg-orange-600 rounded-2xl text-white font-black uppercase tracking-widest text-sm hover:bg-orange-700 transition-all shadow-xl shadow-orange-600/30">Kaydet</button>
                                </div>
                            </div>
                        </div>
                    )
                }

                <div className="p-8 bg-gray-100 dark:bg-[#252830] border-t border-gray-200 dark:border-white/5">
                    <div className="flex justify-between items-end mb-8">
                        <span className="text-gray-500 dark:text-gray-400 font-bold mb-1 uppercase tracking-widest text-xs">Toplam Tutar</span>
                        <span className="text-5xl font-black text-orange-600 dark:text-orange-500">{cart.reduce((sum, item) => sum + (item.price * item.quantity), 0)} <span className="text-xl">₺</span></span>
                    </div>
                    {/* Normal Payment / Order Buttons */}
                    <div className="grid grid-cols-2 gap-3">
                        <button
                            onClick={handleOrderClick}
                            disabled={cart.length === 0}
                            className={`text-white text-xl font-bold py-5 rounded-2xl shadow-xl transition-all active:scale-95 flex items-center justify-center gap-3 ${confirmStep === 1 ? 'bg-green-600 hover:bg-green-700 ring-4 ring-green-600/30 col-span-2' : 'bg-orange-600 hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none'}`}
                        >
                            {confirmStep === 1 ? (<><span>✅</span> Onayla</>) : ('Mutfak')}
                        </button>

                        {confirmStep === 0 && (
                            <button
                                onClick={handleSubmitVeresiye}
                                disabled={cart.length === 0}
                                className="bg-yellow-600 hover:bg-yellow-700 text-white font-bold py-5 rounded-2xl shadow-xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                📒 Cariye Ekle
                            </button>
                        )}
                    </div>
                </div>
            </div >
        </div >
    );
};

export default Home;
