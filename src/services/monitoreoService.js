
import axiosClient from './axiosClient';

const BASE = `${import.meta.env.VITE_API_URL}/api/bff/monitoreo`;

const consultar = async (ruta, signal) => {
    const response = await axiosClient.get(
        `${BASE}/${ruta}`,
        { timeout: 15000, signal }
    );

    return response.data;
};

export const endpointsMonitoreo = {
    analytics: 'kafka/resumen',
    productos: 'kafka/productos',
    cluster: 'kafka/cluster',
    topics: 'kafka/topics',
    groups: 'kafka/groups',
    rabbit: 'rabbit/resumen',
    queues: 'rabbit/queues',
    nodes: 'rabbit/nodes'
};

export const consultarMonitoreo = async (signal) => {
    const entradas = Object.entries(endpointsMonitoreo);

    const resultados = await Promise.allSettled(
        entradas.map(([, ruta]) => consultar(ruta, signal))
    );

    const datos = {};
    const errores = {};

    resultados.forEach((resultado, index) => {
        const nombre = entradas[index][0];

        if (resultado.status === 'fulfilled') {
            datos[nombre] = resultado.value;
        } else {
            errores[nombre] =
                resultado.reason?.response?.status
                || 'Sin conexión';
        }
    });

    return { datos, errores };
};
