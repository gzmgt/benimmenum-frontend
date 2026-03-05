import React, { createContext, useEffect, useState } from 'react';
import io from 'socket.io-client';

export const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
    const [socket, setSocket] = useState(null);

    useEffect(() => {
        // Backend URL
        const ENDPOINT = import.meta.env.VITE_API_BASE_URL
            ? import.meta.env.VITE_API_BASE_URL.replace('/api', '')
            : `http://${window.location.hostname}:3001`;
        const newSocket = io(ENDPOINT, {
            transports: ['websocket'],
            reconnectionAttempts: 5,
        });

        newSocket.on('connect', () => {
            // NEW: SaaS - Join the specific restaurant room
            const restId = localStorage.getItem('restaurantId');
            if (restId) {
                newSocket.emit('join_restaurant', restId);
                console.log('Joined Restaurant Room:', restId);
            }
        });

        // Intercept Print Jobs from Cloud for Native Printing (Android/iOS)
        newSocket.on('print_job', async (job) => {
            const { Capacitor } = await import('@capacitor/core');
            if (Capacitor.isNativePlatform()) {
                try {
                    console.log('Native Print Job Received', job);
                    const { printNativeTCP } = await import('../utils/nativePrinter');
                    // We need to fetch printer IP/Port from backend or local storage.
                    // For now, let's fetch it from the API
                    const api = (await import('../api')).default;
                    const res = await api.get('/settings/printer');
                    const { ip, port } = res.data;

                    await printNativeTCP(ip, port, job.data);
                } catch (error) {
                    console.error('Native printing failed:', error);
                }
            }
        });

        setSocket(newSocket);

        return () => newSocket.close();
    }, []);

    return (
        <SocketContext.Provider value={socket}>
            {children}
        </SocketContext.Provider>
    );
};
