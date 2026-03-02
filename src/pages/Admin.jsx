import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

const Admin = () => {
    const location = useLocation();

    return (
        <div className="flex h-screen bg-gray-100 font-sans">
            {/* Sidebar */}
            <div className="w-64 bg-gray-900 text-white flex flex-col">
                <div className="p-6">
                    <h1 className="text-2xl font-bold">Yönetim Paneli</h1>
                    <p className="text-gray-400 text-sm">Restoran Sistemi</p>
                </div>

                <nav className="flex-1 px-4 space-y-2">
                    <Link
                        to="/admin"
                        className={`block px-4 py-3 rounded-lg transition-colors ${location.pathname === '/admin' ? 'bg-orange-600 text-white' : 'hover:bg-gray-800 text-gray-300'}`}
                    >
                        Genel Bakış
                    </Link>
                    <Link
                        to="/admin/menu"
                        className={`block px-4 py-3 rounded-lg transition-colors ${location.pathname === '/admin/menu' ? 'bg-orange-600 text-white' : 'hover:bg-gray-800 text-gray-300'}`}
                    >
                        Menü Yönetimi
                    </Link>
                    <Link
                        to="/admin/reports"
                        className={`block px-4 py-3 rounded-lg transition-colors ${location.pathname === '/admin/reports' ? 'bg-orange-600 text-white' : 'hover:bg-gray-800 text-gray-300'}`}
                    >
                        Satış Raporları
                    </Link>
                </nav>

                <div className="p-4 border-t border-gray-800">
                    <Link to="/" className="block text-center w-full py-2 bg-gray-800 hover:bg-gray-700 rounded text-gray-300 text-sm">
                        ← Sipariş Ekranına Dön
                    </Link>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-8">
                <Outlet />
            </div>
        </div>
    );
};

export default Admin;
