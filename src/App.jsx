import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { SocketProvider } from './context/SocketContext';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/Layout';
import TablesPage from './pages/TablesPage';
import Home from './pages/Home';
import AdminOrders from './pages/AdminOrders';
import AdminMenu from './pages/AdminMenu';
import AdminReports from './pages/AdminReports';
import AdminDashboard from './pages/AdminDashboard';
import AdminFinancials from './pages/AdminFinancials';
import QuickOrder from './pages/QuickOrder';
import AdminSettings from './pages/AdminSettings';
import CariAccounts from './pages/CariAccounts';
import AdminStock from './pages/AdminStock';
import AdminStockReports from './pages/AdminStockReports';
import RemoteCustomers from './pages/RemoteCustomers';

import Login from './pages/Login';
import Register from './pages/Register';
import SuperAdminDashboard from './pages/SuperAdminDashboard';

const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

function App() {
  return (
    <ThemeProvider>
      <SocketProvider>
        <Router>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/super-admin" element={<SuperAdminDashboard />} />

            {/* Ana Uygulama (Sidebar Layout içinde) - KORUMALI */}
            <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
              {/* <Route index element={<TablesPage />} />  Masalar sayfasını devre dışı bıraktık */}
              <Route index element={<Navigate to="/pos/1" replace />} /> {/* Direkt Ana Salon (Müşteriler) */}
              <Route path="pos/:tableId" element={<Home />} />
              <Route path="veresiye" element={<CariAccounts />} />

              <Route path="admin">
                <Route index element={<AdminDashboard />} /> {/* Admin anasayfa: Dashboard */}
                <Route path="financials" element={<AdminFinancials />} />
                <Route path="orders" element={<AdminOrders />} />
                <Route path="quick-order" element={<QuickOrder />} />
                <Route path="menu" element={<AdminMenu />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="settings" element={<AdminSettings />} />

                {/* Stok Modülü */}
                <Route path="stock" element={<AdminStock />} />
                <Route path="stock-reports" element={<AdminStockReports />} />

                <Route path="remote-customers" element={<RemoteCustomers />} />

                {/* Dashboard linkleri için yönlendirmeler */}
                <Route path="reports/sales" element={<AdminFinancials />} />
                <Route path="reports/payments" element={<AdminFinancials />} />
                <Route path="reports/end-of-day" element={<AdminFinancials />} />
                <Route path="reports/cancellations" element={<AdminFinancials initialFilter="cancelled" />} />
              </Route>
            </Route>
          </Routes>
        </Router>
      </SocketProvider>
    </ThemeProvider>
  );
}

export default App;
