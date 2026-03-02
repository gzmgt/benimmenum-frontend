import React, { useState } from 'react';
import api from '../api';
import { useNavigate, Link } from 'react-router-dom';

const Register = () => {
    const [restaurantName, setRestaurantName] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();

    const [licenseType, setLicenseType] = useState('trial');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleRegister = async (e) => {
        e.preventDefault();
        if (isSubmitting) return; // Prevent double clicks

        setIsSubmitting(true);
        try {
            await api.post('/auth/register', { restaurantName, username, password, licenseType });
            alert('Kayıt başarılı! Giriş yapabilirsiniz.');
            navigate('/login');
        } catch (error) {
            alert('Kayıt başarısız! Lütfen tekrar deneyin.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100 py-10">
            <div className="bg-white p-8 rounded-xl shadow-md w-full max-w-lg">
                <h2 className="text-2xl font-bold mb-6 text-center text-gray-800">Yeni Restoran Kaydı</h2>
                <form onSubmit={handleRegister} className="space-y-4">
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">Abonelik Paketi Seçin</label>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <button
                                type="button"
                                onClick={() => setLicenseType('trial')}
                                className={`p-4 border-2 rounded-xl text-center transition-all ${licenseType === 'trial' ? 'border-orange-500 bg-orange-50' : 'border-gray-200 hover:border-orange-200'}`}
                            >
                                <div className="font-bold text-orange-600">Ücretsiz Deneme</div>
                                <div className="text-xs text-gray-500 mt-1">14 Gün</div>
                            </button>
                            <button
                                type="button"
                                onClick={() => setLicenseType('annual')}
                                className={`p-4 border-2 rounded-xl text-center transition-all ${licenseType === 'annual' ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-blue-200'}`}
                            >
                                <div className="font-bold text-blue-600">Yıllık Lisans</div>
                                <div className="text-xs text-gray-500 mt-1">1 Yıl Sınırsız</div>
                            </button>
                            <button
                                type="button"
                                onClick={() => setLicenseType('lifetime')}
                                className={`p-4 border-2 rounded-xl text-center transition-all ${licenseType === 'lifetime' ? 'border-purple-500 bg-purple-50' : 'border-gray-200 hover:border-purple-200'}`}
                            >
                                <div className="font-bold text-purple-600">Ömür Boyu</div>
                                <div className="text-xs text-gray-500 mt-1">Tek Seferlik</div>
                            </button>
                        </div>
                    </div>

                    <div className="pt-4">
                        <input
                            type="text"
                            placeholder="Restoran Adı"
                            className="w-full p-3 border rounded-lg"
                            value={restaurantName}
                            onChange={(e) => setRestaurantName(e.target.value)}
                        />
                    </div>
                    <div>
                        <input
                            type="text"
                            placeholder="Yönetici Kullanıcı Adı"
                            className="w-full p-3 border rounded-lg"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                        />
                    </div>
                    <div>
                        <input
                            type="password"
                            placeholder="Şifre"
                            className="w-full p-3 border rounded-lg"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className={`w-full text-white p-3 rounded-lg font-bold transition mt-6 ${isSubmitting ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-500 hover:bg-green-600'}`}
                    >
                        {isSubmitting ? 'Kayıt Yapılıyor, Lütfen Bekleyin...' : (licenseType === 'trial' ? 'Ücretsiz Kaydol ve Başla' : 'Satın Al ve Başla (Demo)')}
                    </button>
                </form>
                <div className="mt-6 text-center border-t pt-4">
                    <Link to="/login" className="text-blue-500 hover:underline">Zaten hesabın var mı? Giriş Yap</Link>
                </div>
            </div>
        </div>
    );
};

export default Register;
