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

        setSocket(newSocket);

        return () => newSocket.close();
    }, []);

    return (
        <SocketContext.Provider value={socket}>
            {children}
        </SocketContext.Provider>
    );
};
