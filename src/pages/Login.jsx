import React, { useState } from 'react';
import api from '../api';
import { useNavigate, Link } from 'react-router-dom';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [isSuperAdmin, setIsSuperAdmin] = useState(false);
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        try {
            const endpoint = isSuperAdmin ? '/auth/superadmin/login' : '/auth/login';
            const res = await api.post(endpoint, { username, password });

            localStorage.setItem('token', res.data.token);
            localStorage.setItem('role', res.data.role);
            if (res.data.username) localStorage.setItem('username', res.data.username);
            if (res.data.restaurantId) {
                localStorage.setItem('restaurantId', res.data.restaurantId);
            }

            if (isSuperAdmin) {
                window.location.href = '/super-admin';
            } else {
                window.location.href = '/'; // Force reload to apply auth headers
            }
        } catch (error) {
            alert('Giriş başarısız! Bilgilerinizi kontrol edin.');
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100">
            <div className="bg-white p-8 rounded-xl shadow-md w-full max-w-md">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-bold text-gray-800">{isSuperAdmin ? 'Sistem Yöneticisi' : 'Restoran Girişi'}</h2>
                    <button
                        onClick={() => setIsSuperAdmin(!isSuperAdmin)}
                        className="text-xs text-blue-500 font-bold hover:underline"
                        type="button"
                    >
                        {isSuperAdmin ? 'Normal Giriş' : 'Admin Girişi'}
                    </button>
                </div>
                <form onSubmit={handleLogin} className="space-y-4">
                    <input
                        type="text"
                        placeholder="Kullanıcı Adı"
                        className="w-full p-3 border rounded-lg"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                    />
                    <input
                        type="password"
                        placeholder="Şifre"
                        className="w-full p-3 border rounded-lg"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                    <button type="submit" className={`w-full text-white p-3 rounded-lg font-bold transition ${isSuperAdmin ? 'bg-purple-600 hover:bg-purple-700' : 'bg-orange-500 hover:bg-orange-600'}`}>
                        Giriş Yap
                    </button>
                </form>
                {!isSuperAdmin && (
                    <div className="mt-4 text-center">
                        <Link to="/register" className="text-blue-500 hover:underline">Hesabın yok mu? Kayıt Ol</Link>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Login;
