import React, { useEffect, useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { SocketContext } from '../context/SocketContext';

const TablesPage = () => {
    const [tables, setTables] = useState([]);
    const [filter, setFilter] = useState('ALL'); // ALL, Salon, Bahçe, Teras
    const navigate = useNavigate();
    const socket = useContext(SocketContext);

    useEffect(() => {
        fetchTables();

        if (socket) {
            socket.on('table_updated', () => {
                fetchTables();
            });
        }
        return () => {
            if (socket) socket.off('table_updated');
        }
    }, [socket]);

    const fetchTables = () => {
        api.get('/tables').then(res => setTables(res.data));
    };

    const [editMode, setEditMode] = useState(false);
    const [newTable, setNewTable] = useState({ name: '', section: 'İç Mekan' });

    // ... existing useEffect ...

    const handleAddTable = async () => {
        if (!newTable.name) return alert('Masa adı giriniz');
        try {
            await api.post('/tables', newTable);
            setNewTable({ name: '', section: 'İç Mekan' });
            alert('Masa başarıyla eklendi');
        } catch (error) {
            console.error(error);
            alert('Masa eklenirken hata oluştu: ' + (error.response?.data?.error || error.message));
        }
    };

    const handleDeleteTable = async (id, e) => {
        e.stopPropagation();
        if (window.confirm('Bu masayı silmek istediğinize emin misiniz?')) {
            try {
                await api.delete(`/tables/${id}`);
                alert('Masa silindi');
            } catch (error) {
                console.error(error);
                alert('Masa silinirken hata oluştu: ' + (error.response?.data?.error || error.message));
            }
        }
    };

    // Benzersiz bölümleri bul ve sırala
    const sections = ['ALL', ...new Set(tables.map(t => t.section))];

    const filteredTables = filter === 'ALL'
        ? tables
        : tables.filter(t => t.section === filter);

    return (
        <div className="space-y-6">
            {/* Üst Bar: Filtreler ve Kontroller */}
            <div className="flex flex-col md:flex-row justify-between items-center bg-[#1e2126] p-4 rounded-xl border border-white/5 gap-4">
                <div className="flex space-x-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-hide">
                    {sections.map(sec => (
                        <button
                            key={sec}
                            onClick={() => setFilter(sec)}
                            className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${filter === sec
                                ? 'bg-orange-500 text-white'
                                : 'bg-[#2a2e35] text-gray-400 hover:bg-[#32363e] hover:text-white'
                                }`}
                        >
                            {sec === 'ALL' ? 'Tüm Masalar' : sec}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-4 w-full md:w-auto justify-end">
                    {/* Edit Mode Toggle */}
                    <button
                        onClick={() => setEditMode(!editMode)}
                        className={`px-4 py-2 rounded-lg text-sm font-bold border ${editMode ? 'bg-red-500/20 border-red-500 text-red-500' : 'bg-[#2a2e35] border-gray-600 text-gray-300'}`}
                    >
                        {editMode ? 'Düzenlemeyi Bitir' : 'Masaları Düzenle'}
                    </button>

                    <div className="hidden md:flex items-center space-x-4 text-sm text-gray-400">
                        <div className="flex items-center space-x-2">
                            <div className="w-3 h-3 rounded-full bg-[#2a2e35] border border-gray-600"></div>
                            <span>Boş</span>
                        </div>
                        <div className="flex items-center space-x-2">
                            <div className="w-3 h-3 rounded-full bg-red-900 border border-red-500"></div>
                            <span>Dolu</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Yeni Masa Ekleme Formu (Edit Mode Açıkken) */}
            {editMode && (
                <div className="bg-[#2a2e35] p-4 rounded-xl border border-dashed border-gray-600 flex flex-col md:flex-row gap-4 items-end">
                    <div className="flex-1 w-full">
                        <label className="text-gray-400 text-xs mb-1 block">Masa Adı</label>
                        <input
                            type="text"
                            value={newTable.name}
                            onChange={e => setNewTable({ ...newTable, name: e.target.value })}
                            className="w-full bg-[#1e2126] border border-gray-700 rounded-lg p-2 text-white text-sm focus:border-orange-500 outline-none"
                            placeholder="Örn: Bahçe 6"
                        />
                    </div>
                    <div className="flex-1 w-full">
                        <label className="text-gray-400 text-xs mb-1 block">Bölüm</label>
                        <select
                            value={newTable.section}
                            onChange={e => setNewTable({ ...newTable, section: e.target.value })}
                            className="w-full bg-[#1e2126] border border-gray-700 rounded-lg p-2 text-white text-sm focus:border-orange-500 outline-none"
                        >
                            <option value="İç Mekan">İç Mekan</option>
                            <option value="Bahçe">Bahçe</option>
                            <option value="Teras">Teras</option>
                            <option value="Balkon">Balkon</option>
                        </select>
                    </div>
                    <button
                        onClick={handleAddTable}
                        className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg font-bold text-sm w-full md:w-auto h-[42px]"
                    >
                        + Ekle
                    </button>
                </div>
            )}

            {/* Masalar Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {filteredTables.map(table => (
                    <div
                        key={table.id}
                        onClick={() => !editMode && navigate(`/pos/${table.id}`)}
                        className={`
                            relative h-40 rounded-xl transition-all border
                            flex flex-col justify-between p-4 group
                            ${editMode ? 'cursor-default border-dashed border-gray-500' : 'cursor-pointer hover:scale-[1.02]'}
                            ${table.status === 'occupied' && !editMode
                                ? 'bg-[#2a1b1b] border-red-900/50 hover:border-red-500/50'
                                : 'bg-[#1e2126] border-white/5 hover:border-white/20'
                            }
                        `}
                    >
                        {/* Silme Butonu (Sadece Edit Mode) */}
                        {editMode && (
                            <button
                                onClick={(e) => handleDeleteTable(table.id, e)}
                                className="absolute -top-2 -right-2 bg-red-600 text-white w-8 h-8 rounded-full flex items-center justify-center shadow-lg hover:bg-red-700 z-10"
                            >
                                🗑️
                            </button>
                        )}

                        <div className="flex justify-between items-start">
                            <span className={`text-lg font-bold ${table.status === 'occupied' ? 'text-red-400' : 'text-gray-200'}`}>
                                {table.name}
                            </span>
                            {table.status === 'occupied' && !editMode && (
                                <span className="bg-red-500/20 text-red-500 text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wide">
                                    DOLU
                                </span>
                            )}
                        </div>

                        <div className="text-gray-500 text-sm flex justify-between items-end">
                            <span>{table.section}</span>
                            {editMode && <span className="text-[10px] bg-gray-700 px-1 rounded text-white">ID: {table.id}</span>}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default TablesPage;
