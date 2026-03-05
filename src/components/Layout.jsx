import React, { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

const Layout = () => {
    const location = useLocation();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    // Sidebar Link Bileşeni
    const NavLink = ({ to, icon, text }) => {
        const isActive = location.pathname === to || (to !== '/' && location.pathname.startsWith(to));
        return (
            <Link
                to={to}
                onClick={() => setIsSidebarOpen(false)} // Auto-collapse on link click
                className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-all ${isActive
                    ? 'bg-orange-500 text-white font-medium shadow-lg shadow-orange-500/30'
                    : 'text-gray-500 dark:text-gray-400 hover:text-orange-500 dark:hover:text-white hover:bg-orange-500/5 dark:hover:bg-white/5'
                    }`}
            >
                <span className="text-xl">{icon}</span>
                <span>{text}</span>
            </Link>
        );
    };

    return (
        <div className="flex h-screen bg-gray-50 dark:bg-[#1a1d21] text-gray-800 dark:text-gray-200 font-sans relative transition-colors duration-300">

            {/* Sidebar Backdrop */}
            {isSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-[90] md:hidden backdrop-blur-sm"
                    onClick={() => setIsSidebarOpen(false)}
                ></div>
            )}

            {/* Sidebar */}
            <aside className={`fixed inset-y-0 left-0 w-72 bg-white dark:bg-[#1e2126] border-r border-gray-200 dark:border-white/5 z-[100] transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
                }`}>
                <div className="p-6 flex justify-between items-center">
                    <div className="flex items-center space-x-2">
                        <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center text-white font-bold text-lg">B</div>
                        <h1 className="text-xl font-bold text-white tracking-wide">BenimMenüm</h1>
                    </div>
                    {/* Kapatma Butonu */}
                    <button className="text-gray-400 p-2 hover:bg-white/5 rounded-lg" onClick={() => setIsSidebarOpen(false)}>
                        ✕
                    </button>
                </div>

                <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
                    <NavLink to="/admin" icon="💠" text="Raporlar (Dashboard)" />
                    <NavLink to="/admin/financials" icon="📊" text="Finansans" />
                    <NavLink to="/" icon="👥" text="Müşteriler" />
                    <NavLink to="/admin/remote-customers" icon="📦" text="Uzaktaki Müşteriler" />
                    <NavLink to="/veresiye" icon="📒" text="Cari Hesaplar" />
                    <NavLink to="/admin/quick-order" icon="⚡" text="Hızlı Sipariş" />
                    <NavLink to="/admin/orders" icon="💳" text="Ödeme Al" />
                    <NavLink to="/admin/menu" icon="👥" text="Menü Yönetimi" />

                    <div className="pt-4 pb-2">
                        <p className="px-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">STOK & ENVANTER</p>
                    </div>
                    <NavLink to="/admin/stock" icon="🏗️" text="Stok Giriş/Çıkış" />
                    <NavLink to="/admin/stock-reports" icon="🧪" text="Kullanım Raporu" />

                    <div className="pt-4 pb-2">
                        <p className="px-4 text-xs font-semibold text-gray-600 uppercase tracking-wider">DİĞER</p>
                    </div>
                    <NavLink to="/admin/menu" icon="🍔" text="Menü / Ürünler" />
                    <NavLink to="/admin/reports" icon="📝" text="Eski Raporlar" />
                    <NavLink to="/admin/settings" icon="⚙️" text="Ayarlar" />
                </nav>

                <div className="p-4 border-t border-white/5 space-y-4">
                    <div className="flex items-center space-x-3 px-4 py-2">
                        <div className="w-8 h-8 rounded-full bg-orange-500 text-white flex items-center justify-center font-bold uppercase">{(localStorage.getItem('username') || 'Y')[0]}</div>
                        <div>
                            <p className="text-sm font-medium text-white">{localStorage.getItem('username') || 'Yönetici'}</p>
                            <p className="text-xs text-gray-500">Restoran Hesabı</p>
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            localStorage.clear();
                            window.location.href = '/login';
                        }}
                        className="w-full flex items-center justify-center space-x-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 py-2 rounded-lg transition-colors font-bold text-sm"
                    >
                        <span>🚪</span>
                        <span>Güvenli Çıkış Yap</span>
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <div className="flex-1 flex flex-col h-screen overflow-hidden w-full">
                {/* Header (Mobil uyumluluk veya genel arama için) */}
                <header className="h-16 bg-white dark:bg-[#1e2126] border-b border-gray-200 dark:border-white/5 flex items-center justify-between px-6 transition-colors duration-300">
                    <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
                        <button
                            className="text-gray-800 dark:text-white text-2xl focus:outline-none hover:text-orange-500 transition-colors"
                            onClick={() => setIsSidebarOpen(true)}
                        >
                            <span className="bg-gray-100 dark:bg-[#2a2e35] p-2 rounded-lg border border-gray-200 dark:border-white/10 flex items-center justify-center">☰</span>
                        </button>
                        <span className="font-medium">BenimMenüm - Restoran Yönetim Sistemi</span>
                    </div>
                    <div>
                        {/* Sağ üst araçlar */}
                    </div>
                </header>

                {/* Page Content */}
                <main className="flex-1 overflow-auto p-4 lg:p-6 bg-gray-50 dark:bg-[#1a1d21] transition-colors duration-300">
                    <Outlet />
                </main>
            </div>
        </div>
    );
};

export default Layout;
