import React from 'react';
import { useNavigate } from 'react-router-dom';

const AdminDashboard = () => {
    const navigate = useNavigate();

    const reports = [
        { title: 'Ürün Satış Raporu', icon: '📈', color: 'bg-blue-500', link: '/admin/reports/sales' },
        { title: 'Ödeme Yöntemleri Raporu', icon: '💳', color: 'bg-green-500', link: '/admin/reports/payments' },
        { title: 'Gün sonu Raporları', icon: '📅', color: 'bg-purple-500', link: '/admin/reports/end-of-day' },
        { title: 'Tüm İptalleri Göster', icon: '❌', color: 'bg-red-500', link: '/admin/reports/cancellations' },
    ];

    return (
        <div className="space-y-8">
            <div className="text-center py-6">
                <h2 className="text-3xl font-bold text-gray-800 dark:text-white flex items-center justify-center gap-2">
                    <span className="text-orange-500">⚡</span> Diğer Raporlara Hızlı Erişim
                </h2>
                <p className="text-gray-500 mt-2">Detaylı raporlara hızlı ulaşın</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {reports.map((report, idx) => (
                    <div
                        key={idx}
                        onClick={() => navigate(report.link)}
                        className="bg-white dark:bg-[#1e2126] p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-white/5 cursor-pointer hover:shadow-md transition-all group flex flex-col justify-between h-48"
                    >
                        <div>
                            <div className={`w-12 h-12 rounded-xl ${report.color} flex items-center justify-center text-white text-2xl shadow-lg mb-4`}>
                                {report.icon}
                            </div>
                            <h3 className="font-bold text-gray-800 dark:text-gray-200 text-lg leading-tight">
                                {report.title}
                            </h3>
                        </div>
                        <div className="self-end">
                            <div className="w-8 h-8 rounded-full bg-gray-50 dark:bg-white/10 flex items-center justify-center text-gray-400 group-hover:bg-gray-100 dark:group-hover:bg-white/20 transition-colors">
                                ➝
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default AdminDashboard;
