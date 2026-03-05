import React, { useState, useEffect } from 'react';
import api from '../api';
import { Capacitor } from '@capacitor/core';
import { printNativeTCP } from '../utils/nativePrinter';
import { useTheme } from '../context/ThemeContext';

const AdminSettings = () => {
    const { isDarkMode, toggleTheme } = useTheme();
    const [config, setConfig] = useState({ ip: '', port: 9100 });
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        api.get('/settings/printer').then(res => setConfig(res.data));
    }, []);

    const handleSave = async () => {
        try {
            await api.post('/settings/printer', config);
            showMsg('Ayarlar başarıyla kaydedildi.', 'success');
        } catch (error) {
            showMsg('Kaydetme başarısız.', 'error');
        }
    };

    const handleTest = async () => {
        setLoading(true);
        try {
            if (Capacitor.isNativePlatform()) {
                // Generate simple ESC/POS for Test
                const INIT = '\x1B\x40';
                const ALIGN_CENTER = '\x1B\x61\x01';
                const CUT = '\x1D\x56\x41\x00';
                const testText = INIT + ALIGN_CENTER + 'TEST PRINT OK\n\n\n' + CUT;
                const base64Data = btoa(testText);

                await printNativeTCP(config.ip, config.port, base64Data);
                showMsg('✅ Bağlantı Başarılı! Test çıktısı yazdırıldı (Native).', 'success');
            } else {
                await api.post('/settings/printer/test', config);
                showMsg('✅ Bağlantı Başarılı! Test çıktısı gönderildi.', 'success');
            }
        } catch (error) {
            console.error(error);
            showMsg('❌ Bağlantı Hatası: ' + (error.response?.data?.error || error.message), 'error');
        } finally {
            setLoading(false);
        }
    };

    const showMsg = (msg, type) => {
        setMessage({ text: msg, type });
        setTimeout(() => setMessage(null), 5000);
    };

    return (
        <div className="p-8 text-black dark:text-white max-w-2xl mx-auto transition-colors">
            <h2 className="text-3xl font-bold mb-8 flex items-center justify-between gap-3">
                <span className="flex items-center gap-3">⚙️ Ayarlar</span>
                <button
                    onClick={toggleTheme}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl bg-gray-200 dark:bg-[#1e2126] border border-gray-300 dark:border-white/5 hover:bg-gray-300 dark:hover:bg-[#2a2e35] transition-all"
                >
                    <span className="text-2xl">{isDarkMode ? '☀️' : '🌙'}</span>
                    <span className="text-xs font-bold mt-1 text-gray-700 dark:text-gray-300">{isDarkMode ? 'Açık Tema' : 'Koyu Tema'}</span>
                </button>
            </h2>

            {message && (
                <div className={`p-4 rounded-xl mb-6 font-bold ${message.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>
                    {message.text}
                </div>
            )}

            <div className="bg-[#1e2126] p-8 rounded-2xl shadow-xl border border-white/5">
                <h3 className="text-xl font-bold mb-6 text-orange-500 border-b border-white/10 pb-4">Yazıcı Yapılandırması (Network Printer)</h3>

                <div className="space-y-6">
                    <div>
                        <label className="block text-gray-400 mb-2 font-medium">Yazıcı IP Adresi</label>
                        <input
                            type="text"
                            value={config.ip}
                            onChange={(e) => setConfig({ ...config, ip: e.target.value })}
                            placeholder="Örn: 192.168.0.209"
                            className="w-full bg-[#2a2e35] rounded-xl px-4 py-3 text-white border border-white/10 focus:border-orange-500 outline-none transition-colors"
                        />
                        <p className="text-xs text-gray-500 mt-2">Yazıcının bağlı olduğu yerel ağ IP adresi.</p>
                    </div>

                    <div>
                        <label className="block text-gray-400 mb-2 font-medium">Port</label>
                        <input
                            type="number"
                            value={config.port}
                            onChange={(e) => setConfig({ ...config, port: parseInt(e.target.value) })}
                            placeholder="9100"
                            className="w-full bg-[#2a2e35] rounded-xl px-4 py-3 text-white border border-white/10 focus:border-orange-500 outline-none transition-colors"
                        />
                        <p className="text-xs text-gray-500 mt-2">Genellikle 9100 kullanılır.</p>
                    </div>

                    <div className="flex gap-4 pt-4">
                        <button
                            onClick={handleTest}
                            disabled={loading}
                            className={`${loading ? 'bg-gray-600' : 'bg-blue-600 hover:bg-blue-700'} flex-1 py-3 rounded-xl font-bold transition-all active:scale-95 flex justify-center items-center gap-2`}
                        >
                            {loading ? 'Bağlanıyor...' : '🔄 Bağlantıyı Test Et'}
                        </button>

                        <button
                            onClick={handleSave}
                            disabled={loading}
                            className="bg-green-600 hover:bg-green-700 flex-1 py-3 rounded-xl font-bold transition-all active:scale-95"
                        >
                            💾 Ayarları Kaydet
                        </button>
                    </div>
                </div>
            </div>

            <div className="bg-[#1e2126] p-8 rounded-2xl shadow-xl border border-white/5 mb-8">
                <h3 className="text-xl font-bold mb-6 text-blue-400 border-b border-white/10 pb-4">📋 Müşteri Rehberi (Toplu Yükleme)</h3>

                <div className="space-y-4">
                    <p className="text-sm text-gray-400">
                        Toplu müşteri eklemek için isimleri aşağıya yapıştırın (Her satıra bir isim).
                    </p>
                    <textarea
                        rows="6"
                        placeholder="Ahmet Yılmaz&#10;Ayşe Demir&#10;Mehmet Öz..."
                        className="w-full bg-[#2a2e35] rounded-xl px-4 py-3 text-white border border-white/10 focus:border-blue-500 outline-none transition-colors font-mono text-sm"
                        id="bulkNames"
                    ></textarea>
                    <div className="flex justify-end">
                        <button
                            onClick={async () => {
                                const text = document.getElementById('bulkNames').value;
                                if (!text.trim()) return showMsg('Lütfen isim listesi giriniz.', 'error');

                                const names = text.split('\n').map(n => n.trim()).filter(n => n.length > 0);
                                if (names.length === 0) return showMsg('Geçerli isim bulunamadı.', 'error');

                                setLoading(true);
                                try {
                                    const res = await api.post('/customers/import', { names });
                                    showMsg(`✅ ${res.data.message}`, 'success');
                                    document.getElementById('bulkNames').value = '';
                                } catch (error) {
                                    showMsg('❌ Hata: ' + (error.response?.data?.error || error.message), 'error');
                                } finally {
                                    setLoading(false);
                                }
                            }}
                            disabled={loading}
                            className={`${loading ? 'bg-gray-600' : 'bg-blue-600 hover:bg-blue-700'} py-3 px-8 rounded-xl font-bold transition-all active:scale-95 flex items-center gap-2`}
                        >
                            {loading ? 'Yükleniyor...' : '📥 Listeyi Yükle'}
                        </button>
                    </div>
                </div>
            </div>

            <div className="mt-8 bg-[#1e2126] p-6 rounded-2xl border border-white/5 opacity-70">
                <h4 className="font-bold text-gray-400 mb-2">Bilgilendirme</h4>
                <ul className="list-disc list-inside text-sm text-gray-500 space-y-1">
                    <li>Bu ayar, "Hızlı Satış" ve "Masa Siparişleri" tamamlandığında otomatik fiş yazdırmak için kullanılır.</li>
                    <li>Sisteminiz "Possify FY200E" ile uyumlu ESC/POS komutlarını kullanır.</li>
                    <li>Yazıcı ile sunucu (bu bilgisayar) aynı ağda olmalıdır.</li>
                </ul>
            </div>
        </div>
    );
};

export default AdminSettings;
