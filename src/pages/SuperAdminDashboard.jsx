import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api'; // Or use your api.js

const SuperAdminDashboard = () => {
    const [restaurants, setRestaurants] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const navigate = useNavigate();

    // Sadece Süper Admin giriş yaptıysa
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');

    useEffect(() => {
        if (!token || role !== 'super_admin') {
            navigate('/login');
            return;
        }
        fetchRestaurants();
    }, [navigate, token, role]);

    const fetchRestaurants = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API_URL}/superadmin/restaurants`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setRestaurants(res.data);
            setError(null);
        } catch (err) {
            setError(err.response?.data?.error || 'Veriler alınamadı');
            if (err.response?.status === 401 || err.response?.status === 403) {
                localStorage.clear();
                navigate('/login');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateLicense = async (id, data) => {
        try {
            await axios.put(`${API_URL}/superadmin/restaurants/${id}/license`, data, {
                headers: { Authorization: `Bearer ${token}` }
            });
            // Update local state instead of doing full refetch for better UX
            setRestaurants(prev => prev.map(r => r.id === id ? { ...r, ...data } : r));
            alert('Başarıyla güncellendi');
        } catch (err) {
            alert('Hata: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div className="p-8 text-center text-gray-500">Yükleniyor...</div>;
    if (error) return <div className="p-8 text-center text-red-500 font-bold">{error}</div>;

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col p-8">
            <div className="flex justify-between items-center mb-8 bg-white p-6 rounded-2xl shadow-sm">
                <div>
                    <h1 className="text-3xl font-black text-gray-800">Süper Admin Paneli</h1>
                    <p className="text-gray-500 mt-1">Sistemdeki tüm restoranları ve lisansları yönetin.</p>
                </div>
                <button
                    onClick={() => { localStorage.clear(); navigate('/login'); }}
                    className="bg-red-50 text-red-600 px-6 py-2 rounded-xl font-bold hover:bg-red-100 transition"
                >
                    Güvenli Çıkış
                </button>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase tracking-wider">
                            <tr>
                                <th className="px-6 py-4">ID</th>
                                <th className="px-6 py-4">Restoran Adı</th>
                                <th className="px-6 py-4">Kayıt Tarihi</th>
                                <th className="px-6 py-4 text-center">Durum</th>
                                <th className="px-6 py-4">Lisans Tipi</th>
                                <th className="px-6 py-4">Bitiş Tarihi</th>
                                <th className="px-6 py-4 text-right">İşlemler</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {restaurants.map(r => (
                                <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-6 py-4 text-sm font-mono text-gray-400">#{r.id}</td>
                                    <td className="px-6 py-4">
                                        <div className="font-bold text-gray-800">{r.name}</div>
                                        <div className="text-xs text-gray-400">{r.user_count} Kullanıcı • {r.total_orders} Sipariş</div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-500">
                                        {new Date(r.created_at).toLocaleDateString('tr-TR')}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <button
                                            onClick={() => handleUpdateLicense(r.id, { is_active: !r.is_active })}
                                            className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${r.is_active ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-red-100 text-red-700 hover:bg-red-200'}`}
                                            title="Durumu Değiştirmek İçin Tıklayın"
                                        >
                                            {r.is_active ? '✅ Aktif' : '❌ Pasif (Donduruldu)'}
                                        </button>
                                    </td>
                                    <td className="px-6 py-4">
                                        <select
                                            value={r.license_type || 'trial'}
                                            onChange={(e) => handleUpdateLicense(r.id, { license_type: e.target.value })}
                                            className="bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 outline-none"
                                        >
                                            <option value="trial">Deneme (Trial)</option>
                                            <option value="annual">Yıllık (Annual)</option>
                                            <option value="lifetime">Ömür Boyu (Lifetime)</option>
                                        </select>
                                    </td>
                                    <td className="px-6 py-4">
                                        <input
                                            type="date"
                                            value={r.license_expiry_date ? new Date(r.license_expiry_date).toISOString().split('T')[0] : ''}
                                            onChange={(e) => handleUpdateLicense(r.id, { license_expiry_date: e.target.value })}
                                            className="bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 outline-none"
                                        />
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex gap-2 justify-end">
                                            <button
                                                onClick={() => {
                                                    const newDate = new Date();
                                                    newDate.setFullYear(newDate.getFullYear() + 1);
                                                    handleUpdateLicense(r.id, { license_type: 'annual', license_expiry_date: newDate.toISOString(), is_active: true });
                                                }}
                                                className="bg-blue-100 text-blue-700 hover:bg-blue-200 px-3 py-1 rounded-lg text-xs font-bold transition-colors"
                                            >
                                                +1 Yıl Uzat
                                            </button>
                                            <button
                                                onClick={() => {
                                                    const newDate = new Date();
                                                    newDate.setFullYear(newDate.getFullYear() + 100);
                                                    handleUpdateLicense(r.id, { license_type: 'lifetime', license_expiry_date: newDate.toISOString(), is_active: true });
                                                }}
                                                className="bg-purple-100 text-purple-700 hover:bg-purple-200 px-3 py-1 rounded-lg text-xs font-bold transition-colors"
                                            >
                                                Sınırsız Yap
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default SuperAdminDashboard;
