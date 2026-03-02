import React, { useState, useEffect } from 'react';
import api from '../api';

const AdminStock = () => {
    const [ingredients, setIngredients] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isStockActionModalOpen, setIsStockActionModalOpen] = useState(false);

    // Form States
    const [newItem, setNewItem] = useState({ name: '', unit: 'kg', min_limit: 0 });
    const [stockAction, setStockAction] = useState({ ingredient_id: null, amount: '', type: 'entry', description: '' });

    const fetchIngredients = async () => {
        setLoading(true);
        try {
            const res = await api.get('/ingredients');
            setIngredients(res.data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchIngredients();
    }, []);

    const handleAddItem = async (e) => {
        e.preventDefault();
        try {
            await api.post('/ingredients', newItem);
            setIsAddModalOpen(false);
            setNewItem({ name: '', unit: 'kg', min_limit: 0 });
            alert("Malzeme eklendi");
            fetchIngredients();
        } catch (error) {
            alert("Hata: " + error.message);
        }
    };

    const handleStockAction = async (e) => {
        e.preventDefault();
        try {
            const amount = parseFloat(stockAction.amount);
            if (!amount || amount <= 0) return alert("Geçersiz miktar");

            const finalAmount = (stockAction.type === 'entry' || stockAction.type === 'correction_plus')
                ? amount
                : -amount;

            await api.post('/stock/transaction', {
                ingredient_id: stockAction.ingredient_id,
                change_amount: finalAmount,
                process_type: stockAction.type,
                description: stockAction.description
            });

            setIsStockActionModalOpen(false);
            setStockAction({ ingredient_id: null, amount: '', type: 'entry', description: '' });
            alert("Stok hareketi kaydedildi");
            fetchIngredients();
        } catch (error) {
            alert("Hata: " + error.message);
        }
    };

    const openStockModal = (ingredient, type) => {
        setStockAction({
            ingredient_id: ingredient.id,
            amount: '',
            type: type, // 'entry' or 'exit'
            description: '',
            ingredientName: ingredient.name,
            unit: ingredient.unit
        });
        setIsStockActionModalOpen(true);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-[#1e2126] p-6 rounded-2xl border border-white/5 shadow-lg">
                <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                    <span className="bg-blue-600 p-2 rounded-lg text-lg">📦</span> Stok Yönetimi
                </h2>
                <button
                    onClick={() => setIsAddModalOpen(true)}
                    className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg flex items-center gap-2"
                >
                    <span>+</span> Yeni Malzeme Tanımla
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {ingredients.map(item => (
                    <div key={item.id} className="bg-[#1e2126] border border-white/5 rounded-2xl p-6 shadow-md hover:border-white/10 transition-all group relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-50 text-4xl group-hover:opacity-100 transition-opacity">📦</div>

                        <h3 className="text-xl font-bold text-white mb-1">{item.name}</h3>
                        <div className="text-sm text-gray-400 mb-4">Min Limit: {item.min_limit} {item.unit}</div>

                        <div className={`text-3xl font-bold mb-6 ${item.current_stock <= item.min_limit ? 'text-red-500' : 'text-green-500'}`}>
                            {item.current_stock} <span className="text-lg text-gray-400">{item.unit}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={() => openStockModal(item, 'entry')}
                                className="bg-green-600/20 hover:bg-green-600 text-green-500 hover:text-white py-2 rounded-lg font-bold transition-all border border-green-600/30"
                            >
                                + Giriş
                            </button>
                            <button
                                onClick={() => openStockModal(item, 'exit')}
                                className="bg-red-600/20 hover:bg-red-600 text-red-500 hover:text-white py-2 rounded-lg font-bold transition-all border border-red-600/30"
                            >
                                - Çıkış
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Yeni Malzeme Modal */}
            {isAddModalOpen && (
                <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
                    <div className="bg-[#252830] w-full max-w-md rounded-2xl p-8 border border-white/10 shadow-2xl">
                        <h3 className="text-2xl font-bold text-white mb-6">Yeni Malzeme Ekle</h3>
                        <form onSubmit={handleAddItem} className="space-y-4">
                            <div>
                                <label className="text-gray-400 text-sm block mb-1">Malzeme Adı</label>
                                <input required type="text" value={newItem.name} onChange={e => setNewItem({ ...newItem, name: e.target.value })} className="w-full bg-[#1a1d21] border border-white/10 rounded-xl p-3 text-white focus:border-blue-500 outline-none" placeholder="Örn: Domates" />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-gray-400 text-sm block mb-1">Birim</label>
                                    <select value={newItem.unit} onChange={e => setNewItem({ ...newItem, unit: e.target.value })} className="w-full bg-[#1a1d21] border border-white/10 rounded-xl p-3 text-white focus:border-blue-500 outline-none">
                                        <option value="kg">KG</option>
                                        <option value="lt">LT</option>
                                        <option value="adet">Adet</option>
                                        <option value="porsiyon">Porsiyon</option>
                                        <option value="gr">Gram</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-gray-400 text-sm block mb-1">Kritik Bakiye</label>
                                    <input type="number" value={newItem.min_limit} onChange={e => setNewItem({ ...newItem, min_limit: e.target.value })} className="w-full bg-[#1a1d21] border border-white/10 rounded-xl p-3 text-white focus:border-blue-500 outline-none" />
                                </div>
                            </div>
                            <div className="flex gap-3 mt-6">
                                <button type="button" onClick={() => setIsAddModalOpen(false)} className="flex-1 bg-gray-700 text-white py-3 rounded-xl font-bold hover:bg-gray-600">İptal</button>
                                <button type="submit" className="flex-1 bg-green-600 text-white py-3 rounded-xl font-bold hover:bg-green-700">Kaydet</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Stok Giriş/Çıkış Modal */}
            {isStockActionModalOpen && (
                <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
                    <div className="bg-[#252830] w-full max-w-md rounded-2xl p-8 border border-white/10 shadow-2xl">
                        <h3 className="text-2xl font-bold text-white mb-2">
                            {stockAction.type === 'entry' ? '🟢 Stok Girişi' : '🔴 Stok Çıkışı'}
                        </h3>
                        <p className="text-gray-400 mb-6 font-bold text-lg">{stockAction.ingredientName}</p>

                        <form onSubmit={handleStockAction} className="space-y-4">
                            <div>
                                <label className="text-gray-400 text-sm block mb-1">Miktar ({stockAction.unit})</label>
                                <input autoFocus required type="number" step="0.01" value={stockAction.amount} onChange={e => setStockAction({ ...stockAction, amount: e.target.value })} className="w-full bg-[#1a1d21] border border-white/10 rounded-xl p-3 text-white focus:border-blue-500 outline-none text-2xl font-bold" placeholder="0.00" />
                            </div>
                            <div>
                                <label className="text-gray-400 text-sm block mb-1">Açıklama / Sebep</label>
                                <input type="text" value={stockAction.description} onChange={e => setStockAction({ ...stockAction, description: e.target.value })} className="w-full bg-[#1a1d21] border border-white/10 rounded-xl p-3 text-white focus:border-blue-500 outline-none" placeholder={stockAction.type === 'entry' ? 'Fatura No, Tedarikçi vb.' : 'Kullanım, Zayi, vb.'} />
                            </div>

                            {stockAction.type === 'exit' && (
                                <div className="flex gap-2">
                                    <button type="button" onClick={() => setStockAction({ ...stockAction, type: 'exit' })} className={`flex-1 py-2 rounded-lg border text-sm font-bold ${stockAction.type === 'exit' ? 'bg-red-500 text-white border-red-500' : 'text-gray-400 border-white/10'}`}>Normal Çıkış</button>
                                    <button type="button" onClick={() => setStockAction({ ...stockAction, type: 'waste' })} className={`flex-1 py-2 rounded-lg border text-sm font-bold ${stockAction.type === 'waste' ? 'bg-orange-500 text-white border-orange-500' : 'text-gray-400 border-white/10'}`}>Zayi/Çöp</button>
                                </div>
                            )}

                            <div className="flex gap-3 mt-6">
                                <button type="button" onClick={() => setIsStockActionModalOpen(false)} className="flex-1 bg-gray-700 text-white py-3 rounded-xl font-bold hover:bg-gray-600">İptal</button>
                                <button type="submit" className={`flex-1 py-3 rounded-xl font-bold text-white shadow-lg ${stockAction.type === 'entry' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}>
                                    {stockAction.type === 'entry' ? 'Girişi Onayla' : 'Çıkışı Onayla'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminStock;
