import React, { useState, useEffect } from 'react';
import api from '../api';

const AdminMenu = () => {
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [ingredients, setIngredients] = useState([]); // Stok Malzemeleri

    // Form States
    // Form States
    const [newCatName, setNewCatName] = useState('');
    const [newCatImage, setNewCatImage] = useState(''); // YENİ: Kategori görseli

    const [editingCategory, setEditingCategory] = useState(null);
    const [editCatName, setEditCatName] = useState('');
    const [editCatImage, setEditCatImage] = useState('');

    // Modal & Edit States
    const [showModal, setShowModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [currentProduct, setCurrentProduct] = useState(null);

    const [prodName, setProdName] = useState('');
    const [prodPrice, setProdPrice] = useState('');
    const [prodCat, setProdCat] = useState('');
    const [prodImage, setProdImage] = useState(''); // YENİ: Ürün görseli

    // Image Search States
    const [showImageSearch, setShowImageSearch] = useState(false);
    const [imageResults, setImageResults] = useState([]);
    const [searchLoading, setSearchLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [imageSearchTarget, setImageSearchTarget] = useState('product'); // 'product' | 'category'

    // Reçete States
    const [productIngredients, setProductIngredients] = useState([]);
    const [selectedIngredientId, setSelectedIngredientId] = useState('');
    const [newIngredientQty, setNewIngredientQty] = useState('');

    const [notification, setNotification] = useState(null);

    useEffect(() => {
        fetchData();
        fetchIngredients();
    }, []);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    const fetchData = () => {
        api.get('/categories').then(res => setCategories(res.data));
        api.get('/products').then(res => setProducts(res.data));
    };

    const fetchIngredients = async () => {
        try {
            const res = await api.get('/ingredients');
            setIngredients(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    const fetchProductIngredients = async (productId) => {
        try {
            const res = await api.get(`/products/${productId}/ingredients`);
            setProductIngredients(res.data);
        } catch (error) {
            console.error(error);
        }
    };

    const handleAddCategory = async (e) => {
        e.preventDefault();
        try {
            await api.post('/categories', { name: newCatName, image_url: newCatImage });
            setNewCatName('');
            setNewCatImage('');
            fetchData();
            showNotification('✅ Kategori başarıyla eklendi');
        } catch (error) {
            showNotification('❌ Hata: ' + (error.response?.data?.error || error.message), 'error');
        }
    };

    const handleSaveCategory = async (e) => {
        e.preventDefault();
        try {
            await api.put(`/categories/${editingCategory.id}`, { name: editCatName, image_url: editCatImage });
            setEditingCategory(null);
            fetchData();
            showNotification('✅ Kategori başarıyla güncellendi');
        } catch (error) {
            showNotification('❌ Hata: ' + (error.response?.data?.error || error.message), 'error');
        }
    };

    // Modal Açma (Yeni Ekleme veya Düzenleme)
    const openModal = (product = null) => {
        if (product) {
            setIsEditing(true);
            setCurrentProduct(product);
            setProdName(product.name);
            setProdPrice(product.price);
            setProdCat(product.category_id);
            setProdImage(product.image_url || '');
            fetchProductIngredients(product.id);
        } else {
            setIsEditing(false);
            setCurrentProduct(null);
            setProdName('');
            setProdPrice('');
            setProdCat('');
            setProdImage('');
            setProductIngredients([]);
        }
        setShowModal(true);
    };

    const handleSaveProduct = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                category_id: prodCat,
                name: prodName,
                price: parseFloat(prodPrice),
                image_url: prodImage
            };

            if (isEditing && currentProduct) {
                await api.put(`/products/${currentProduct.id}`, payload);
                showNotification('✅ Ürün başarıyla güncellendi');
                fetchData();
            } else {
                const res = await api.post('/products', payload);
                setCurrentProduct(res.data);
                setIsEditing(true);
                showNotification('✅ Ürün başarıyla eklendi, artık reçete ayarlayabilirsiniz.');
                fetchData();
            }
        } catch (error) {
            showNotification('❌ Hata: ' + (error.response?.data?.error || error.message), 'error');
        }
    };

    // Görsel Arama İşlemi
    const handleSearchImage = async (target = 'product', forceQuery = null) => {
        const query = forceQuery || (target === 'product' ? prodName : target === 'editCategory' ? editCatName : newCatName);
        if (!query) {
            alert('Lütfen arama için bir isim girin!');
            return;
        }
        setSearchQuery(query);
        setImageSearchTarget(target);
        setSearchLoading(true);
        setShowImageSearch(true);
        try {
            const res = await api.get(`/images/search?q=${encodeURIComponent(query)}`);
            setImageResults(res.data.slice(0, 15));
        } catch (err) {
            alert('Görsel aranırken bir hata oluştu');
            setShowImageSearch(false);
        } finally {
            setSearchLoading(false);
        }
    };

    const handleSelectImage = (url) => {
        if (imageSearchTarget === 'category') {
            setNewCatImage(url);
        } else if (imageSearchTarget === 'editCategory') {
            setEditCatImage(url);
        } else {
            setProdImage(url);
        }
        setShowImageSearch(false);
    };

    // Reçete İşlemleri
    const handleAddIngredientToProduct = async () => {
        if (!selectedIngredientId || !newIngredientQty || !currentProduct?.id) return;
        try {
            await api.post(`/products/${currentProduct.id}/ingredients`, {
                ingredient_id: selectedIngredientId,
                quantity: parseFloat(newIngredientQty)
            });
            fetchProductIngredients(currentProduct.id);
            setNewIngredientQty('');
        } catch (error) {
            alert("Hata: " + error.message);
        }
    };

    const handleRemoveIngredientFromProduct = async (rowId) => {
        try {
            await api.delete(`/products/${currentProduct.id}/ingredients/${rowId}`);
            fetchProductIngredients(currentProduct.id);
        } catch (error) {
            alert("Hata: " + error.message);
        }
    };

    return (
        <div className="space-y-8 relative pb-20">
            {notification && (
                <div className={`fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-2xl z-50 text-white font-bold animate-bounce ${notification.type === 'error' ? 'bg-red-600' : (notification.type === 'info' ? 'bg-blue-600' : 'bg-green-600')}`}>
                    {notification.message}
                </div>
            )}

            <div className="flex justify-between items-center">
                <h2 className="text-3xl font-bold text-gray-800 dark:text-white">Menü Yönetimi</h2>
                <button onClick={() => openModal()} className="bg-green-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-green-700 transition">
                    + Yeni Ürün Ekle
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Kategori Ekleme Paneli */}
                <div className="md:col-span-1 bg-white dark:bg-[#1e2126] p-6 rounded-xl shadow-sm border border-gray-200 dark:border-white/5 h-fit">
                    <h3 className="text-xl font-bold mb-4 text-gray-800 dark:text-white">Kategoriler</h3>
                    <form onSubmit={handleAddCategory} className="space-y-4 mb-6">
                        <div className="flex gap-2">
                            <input
                                type="text"
                                placeholder="Yeni Kategori Adı"
                                value={newCatName}
                                onChange={(e) => setNewCatName(e.target.value)}
                                className="flex-1 rounded-lg border-gray-300 dark:bg-[#252830] dark:border-white/10 dark:text-white p-2 border outline-none focus:border-orange-500"
                                required
                            />
                            <button
                                type="button"
                                onClick={() => handleSearchImage('category', newCatName)}
                                className="bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 border border-blue-500/30 px-3 rounded-lg font-bold transition-all flex items-center justify-center"
                                title="İnternetten Görsel Bul"
                            >
                                🖼️
                            </button>
                            <button type="submit" className="bg-green-600 text-white px-4 rounded-lg hover:bg-green-700 font-bold">
                                +
                            </button>
                        </div>
                        {newCatImage && (
                            <div className="flex items-center gap-3 bg-[#2a2e35] p-2 rounded-lg border border-white/10">
                                <img src={newCatImage} alt="Seçilen Kategori" className="w-10 h-10 object-cover rounded-md" />
                                <span className="text-gray-300 text-sm flex-1 truncate">Görsel eklendi</span>
                                <button type="button" onClick={() => setNewCatImage('')} className="text-red-500 text-xs hover:underline font-bold px-2">Kaldır</button>
                            </div>
                        )}
                    </form>
                    <div className="flex flex-col gap-2">
                        {categories.map(c => (
                            <div key={c.id}>
                                {editingCategory?.id === c.id ? (
                                    <form onSubmit={handleSaveCategory} className="flex flex-col gap-2 bg-[#2a2e35] p-3 rounded-xl border border-white/10">
                                        <div className="flex gap-2">
                                            <input type="text" value={editCatName} onChange={(e) => setEditCatName(e.target.value)} className="flex-1 rounded-lg border-gray-300 dark:bg-[#1e2126] dark:border-white/10 dark:text-white p-2 border outline-none text-sm" required />
                                            <button type="button" onClick={() => handleSearchImage('editCategory', editCatName)} className="bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 p-2 rounded-lg transition-all" title="Görsel Bul">🖼️</button>
                                        </div>
                                        {editCatImage && (
                                            <div className="flex items-center gap-2">
                                                <img src={editCatImage} alt="Seçilen" className="w-8 h-8 object-cover rounded" />
                                                <button type="button" onClick={() => setEditCatImage('')} className="text-red-500 text-xs hover:underline">Kaldır</button>
                                            </div>
                                        )}
                                        <div className="flex gap-2">
                                            <button type="submit" className="flex-1 bg-green-600 text-white py-1.5 rounded-lg text-sm font-bold">Kaydet</button>
                                            <button type="button" onClick={() => setEditingCategory(null)} className="flex-1 bg-gray-600 text-white py-1.5 rounded-lg text-sm font-bold">İptal</button>
                                        </div>
                                    </form>
                                ) : (
                                    <div className="flex items-center justify-between gap-2 bg-gray-100 dark:bg-[#252830] pl-2 pr-3 py-1.5 rounded-xl border border-gray-200 dark:border-white/5 group transition-colors hover:border-orange-500/30">
                                        <div className="flex items-center gap-2">
                                            {c.image_url ? (
                                                <img src={c.image_url} alt={c.name} className="w-8 h-8 rounded-lg object-cover" />
                                            ) : (
                                                <div className="w-8 h-8 rounded-lg bg-gray-300 dark:bg-white/10 flex items-center justify-center text-[10px]">📷</div>
                                            )}
                                            <span className="text-gray-800 dark:text-gray-300 text-sm font-medium">{c.name}</span>
                                        </div>
                                        <button onClick={() => { setEditingCategory(c); setEditCatName(c.name); setEditCatImage(c.image_url || ''); }} className="text-gray-400 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity">✏️</button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Ürün Listesi */}
                <div className="md:col-span-2 bg-white dark:bg-[#1e2126] rounded-xl shadow-sm border border-gray-200 dark:border-white/5 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 dark:border-white/5 bg-gray-50 dark:bg-[#252830]">
                        <h3 className="font-bold text-gray-700 dark:text-gray-200">Ürün Listesi</h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200 dark:divide-white/5">
                            <thead className="bg-gray-50 dark:bg-[#252830]">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Kategori</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Ürün Adı</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Fiyat</th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">İşlem</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white dark:bg-[#1e2126] divide-y divide-gray-200 dark:divide-white/5">
                                {products.map(p => (
                                    <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{p.category_name}</td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                {p.image_url ? (
                                                    <img src={p.image_url} alt={p.name} className="w-10 h-10 rounded-full object-cover border border-white/10" />
                                                ) : (
                                                    <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-[#2a2e35] flex items-center justify-center text-gray-500 text-[10px] font-bold border border-white/10 text-center leading-none">Görsel<br />Yok</div>
                                                )}
                                                <span className="text-sm font-bold text-gray-900 dark:text-white">{p.name}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{p.price} TL</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                            <button onClick={() => openModal(p)} className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 font-bold">
                                                Düzenle / Reçete
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* PRODUCT MODAL */}
            {showModal && (
                <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
                    <div className="bg-[#1e2126] w-full max-w-2xl rounded-2xl border border-white/10 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                        <div className="p-6 border-b border-white/10 flex justify-between items-center bg-[#252830]">
                            <h3 className="text-xl font-bold text-white">{isEditing ? `Düzenle: ${currentProduct.name}` : 'Yeni Ürün Ekle'}</h3>
                            <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-white text-2xl">&times;</button>
                        </div>

                        <div className="p-6 overflow-y-auto flex-1">
                            <form onSubmit={handleSaveProduct} className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">Kategori</label>
                                        <select
                                            value={prodCat}
                                            onChange={(e) => setProdCat(e.target.value)}
                                            className="w-full bg-[#2a2e35] rounded-xl px-4 py-2 text-white border border-white/10 outline-none focus:border-orange-500"
                                            required
                                        >
                                            <option value="">Seçiniz...</option>
                                            {categories.map(c => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">Fiyat (TL)</label>
                                        <input
                                            type="number"
                                            value={prodPrice}
                                            onChange={(e) => setProdPrice(e.target.value)}
                                            className="w-full bg-[#2a2e35] rounded-xl px-4 py-2 text-white border border-white/10 outline-none focus:border-orange-500"
                                            required
                                        />
                                    </div>
                                    <div className="col-span-2">
                                        <label className="block text-sm font-medium text-gray-400 mb-1">Ürün Adı & Görseli</label>
                                        <div className="flex gap-4">
                                            <div className="flex-1">
                                                <input
                                                    type="text"
                                                    value={prodName}
                                                    onChange={(e) => setProdName(e.target.value)}
                                                    className="w-full bg-[#2a2e35] rounded-xl px-4 py-3 text-white border border-white/10 outline-none focus:border-orange-500 mb-2"
                                                    placeholder="Örn: Coca Cola Kutu"
                                                    required
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleSearchImage}
                                                    className="w-full bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 border border-blue-500/30 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-2"
                                                >
                                                    <span>🖼️</span> İnternetten Fotoğraf Bul
                                                </button>
                                            </div>
                                            {(prodImage || isEditing) && (
                                                <div className="w-24 h-24 rounded-xl border-2 border-dashed border-white/10 flex items-center justify-center overflow-hidden bg-[#1e2126] shrink-0 relative group">
                                                    {prodImage ? (
                                                        <>
                                                            <img src={prodImage} alt="Preview" className="w-full h-full object-cover" />
                                                            <button
                                                                type="button"
                                                                onClick={() => setProdImage('')}
                                                                className="absolute inset-0 bg-black/60 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                                            >
                                                                Kaldır
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <span className="text-gray-500 text-xs text-center px-2">Görsel<br />Yok</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <button type="submit" className="w-full bg-green-600 hover:bg-green-700 text-white py-3 rounded-xl font-bold transition-all mt-4">
                                    {isEditing ? 'Değişiklikleri Kaydet' : 'Ürünü Kaydet'}
                                </button>
                            </form>

                            {/* REÇETE BÖLÜMÜ - Sadece Düzenleme Modunda */}
                            {isEditing && (
                                <div className="mt-8 border-t border-white/10 pt-6">
                                    <h4 className="text-lg font-bold text-orange-500 mb-4 flex items-center gap-2">
                                        <span>🧪</span> Otomatik Stok Düşümü (Reçete)
                                    </h4>
                                    <p className="text-xs text-gray-500 mb-4">Bu ürün satıldığında stoktan düşülecek malzemeleri seçin.</p>

                                    <div className="bg-[#2a2e35] p-4 rounded-xl border border-white/5 mb-4">
                                        <div className="flex gap-2 mb-4">
                                            <select
                                                className="flex-1 bg-[#1e2126] text-white text-sm p-2 rounded-lg outline-none border border-white/10"
                                                value={selectedIngredientId}
                                                onChange={e => setSelectedIngredientId(e.target.value)}
                                            >
                                                <option value="">Malzeme Seç...</option>
                                                {ingredients.map(ing => (
                                                    <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>
                                                ))}
                                            </select>
                                            <input
                                                type="number"
                                                className="w-24 bg-[#1e2126] text-white text-sm p-2 rounded-lg outline-none border border-white/10"
                                                placeholder="Miktar"
                                                value={newIngredientQty}
                                                onChange={e => setNewIngredientQty(e.target.value)}
                                            />
                                            <button
                                                onClick={handleAddIngredientToProduct}
                                                disabled={!selectedIngredientId || !newIngredientQty}
                                                className="bg-orange-600 hover:bg-orange-700 text-white px-4 rounded-lg font-bold disabled:opacity-50"
                                            >
                                                Ekle
                                            </button>
                                        </div>

                                        <div className="space-y-2 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
                                            {productIngredients.length === 0 ? (
                                                <div className="text-center text-gray-500 text-sm py-4">Reçete boş.</div>
                                            ) : (
                                                productIngredients.map(ing => (
                                                    <div key={ing.id} className="flex justify-between items-center bg-[#1e2126] p-3 rounded-lg border border-white/5">
                                                        <span className="text-gray-200 font-medium">{ing.name}</span>
                                                        <div className="flex items-center gap-4">
                                                            <span className="text-orange-400 font-bold">{ing.quantity} {ing.unit}</span>
                                                            <button
                                                                onClick={() => handleRemoveIngredientFromProduct(ing.id)}
                                                                className="text-red-500 hover:text-white bg-red-500/10 hover:bg-red-500 w-6 h-6 flex items-center justify-center rounded transition-all"
                                                            >
                                                                &times;
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* IMAGE SEARCH MODAL */}
            {showImageSearch && (
                <div className="fixed inset-0 bg-black/90 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-[#1e2126] w-full max-w-4xl rounded-2xl border border-white/10 shadow-2xl overflow-hidden flex flex-col h-[80vh]">
                        <div className="p-6 border-b border-white/10 flex justify-between items-center bg-[#252830]">
                            <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                <span>🔍</span> "{prodName}" İçin Görsel Sonuçları
                            </h3>
                            <button onClick={() => setShowImageSearch(false)} className="text-gray-400 hover:text-white text-3xl leading-none">&times;</button>
                        </div>
                        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
                            {searchLoading ? (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-4">
                                    <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
                                    <p className="animate-pulse">Görseller aranıyor...</p>
                                </div>
                            ) : imageResults.length > 0 ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                    {imageResults.map((img, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => handleSelectImage(img.url)}
                                            className="relative aspect-square rounded-xl overflow-hidden group bg-white/5 border border-white/10 hover:border-orange-500 transition-all transform hover:scale-105"
                                        >
                                            <img
                                                src={img.url}
                                                alt="Search result"
                                                className="w-full h-full object-cover"
                                                onError={(e) => { e.target.style.display = 'none'; e.target.parentElement.classList.add('hidden'); }}
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                                                <span className="text-white text-xs font-bold w-full text-center bg-orange-600 rounded py-1">Seç</span>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-gray-500 space-y-2">
                                    <span className="text-4xl">😕</span>
                                    <p>Görsel bulunamadı, farklı bir isim deneyin.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminMenu;
