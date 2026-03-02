import axios from 'axios';

// Backend URL'i. Geliştirme ortamında localhost veya IP adresi olabilir.
// Vite proxy'si kullanabiliriz veya direkt IP verebiliriz.
// Şimdilik window.location.hostname kullanarak dinamik yapalım, böylece telefondan girince de çalışır.
const baseURL = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:3001/api`;

const api = axios.create({
    baseURL,
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            localStorage.removeItem('token');
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

export default api;
