
import React, { useEffect, useState } from 'react';
import { consultarMonitoreo } from '../services/monitoreoService';
import './MonitoreoPage.css';

const metricasKafka = [
    ['pedidosAceptados', 'Pedidos aceptados'],
    ['eventosPedidosProcesados', 'Eventos de pedidos'],
    ['eventosCatalogoProcesados', 'Eventos de catálogo'],
    ['unidadesSolicitadas', 'Unidades solicitadas'],
    ['unidadesDescontadas', 'Unidades descontadas'],
    ['productosRegistrados', 'Productos registrados'],
    ['eventosDuplicados', 'Eventos duplicados'],
    ['eventosDemoIgnorados', 'Eventos demo ignorados'],
    ['eventosRechazados', 'Eventos rechazados']
];

const metricasRabbit = [
    ['notificacionesProcesadas', 'Notificaciones'],
    ['auditoriasProcesadas', 'Auditorías'],
    ['notificacionesDuplicadas', 'Notificaciones duplicadas'],
    ['auditoriasDuplicadas', 'Auditorías duplicadas'],
    ['eventosInvalidos', 'Eventos inválidos'],
    ['reintentosAgotados', 'Reintentos agotados']
];

const lista = valor => Array.isArray(valor) ? valor : [];

function Metrica({ titulo, valor, anterior, color }) {
    const diferencia =
        typeof valor === 'number' &&
        typeof anterior === 'number'
            ? valor - anterior
            : null;

    return (
        <div className="mon-metrica">
            <span>{titulo}</span>

            <strong style={{ color }}>
                {valor ?? '—'}
            </strong>

            {diferencia !== null && (
                <small>
                    {diferencia > 0 ? '+' : ''}
                    {diferencia} desde la marca
                </small>
            )}
        </div>
    );
}

function Seccion({ titulo, color, children }) {
    return (
        <section className="mon-seccion">
            <h2 style={{ color }}>{titulo}</h2>
            {children}
        </section>
    );
}

function SinDatos() {
    return <p className="mon-muted">Información no disponible.</p>;
}

export default function MonitoreoPage() {
    const [datos, setDatos] = useState({});
    const [errores, setErrores] = useState({});
    const [ultimaConsulta, setUltimaConsulta] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [referencia, setReferencia] = useState(null);
    const [version, setVersion] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let activo = true;
        let timer;

        const cargar = async () => {
            setCargando(true);

            try {
                const resultado = await consultarMonitoreo(
                    controller.signal
                );

                if (!activo) return;

                setDatos(resultado.datos);
                setErrores(resultado.errores);
                setUltimaConsulta(new Date());

            } catch {
                if (activo) {
                    setDatos({});
                    setErrores({
                        general: 'No se pudo consultar'
                    });
                }
            } finally {
                if (activo) {
                    setCargando(false);
                    timer = setTimeout(cargar, 5000);
                }
            }
        };

        cargar();

        return () => {
            activo = false;
            controller.abort();
            clearTimeout(timer);
        };
    }, [version]);

    const topics = lista(datos.topics);
    const groups = lista(datos.groups);
    const brokers = lista(datos.cluster?.brokers);
    const nodes = lista(datos.nodes);

    const queues = lista(datos.queues).filter(q =>
        [
            'catalogo.stock.queue',
            'pedidos.notificacion.queue',
            'pedidos.auditoria.queue',
            'catalogo.stock.dlq',
            'pedidos.notificacion.dlq',
            'pedidos.auditoria.dlq'
        ].includes(q.name)
    );

    const lagTotal = datos.groups
        ? groups.reduce((sum, group) =>
            sum + (group.totalLag ?? 0), 0)
        : null;

    return (
        <div className="monitoreo">

            <div className="mon-header">
                <div>
                    <h2>Monitoreo de infraestructura</h2>
                    <p>
                        Apache Kafka y RabbitMQ · Datos en vivo
                    </p>
                    <small>
                        {ultimaConsulta
                            ? `Última consulta: ${
                                ultimaConsulta.toLocaleTimeString('es-CL')
                            }`
                            : 'Conectando...'}
                        {cargando ? ' · Actualizando...' : ''}
                    </small>
                </div>

                <div className="mon-actions">
                    <button
                        onClick={() => setVersion(v => v + 1)}
                        disabled={cargando}
                    >
                        Actualizar
                    </button>

                    <button
                        onClick={() => setReferencia({
                            analytics: datos.analytics,
                            rabbit: datos.rabbit
                        })}
                        disabled={!datos.analytics || !datos.rabbit}
                    >
                        Marcar antes del pedido
                    </button>

                    {referencia && (
                        <button onClick={() => setReferencia(null)}>
                            Quitar marca
                        </button>
                    )}
                </div>
            </div>

            {Object.keys(errores).length > 0 && (
                <div className="mon-alert">
                    Algunos servicios no respondieron:
                    {' '}
                    {Object.entries(errores)
                        .map(([k, v]) => `${k} (${v})`)
                        .join(' · ')}
                </div>
            )}

            <div className="mon-grid">
                <Metrica
                    titulo="Brokers Kafka"
                    valor={datos.cluster?.brokerCount}
                    color="#0d9488"
                />
                <Metrica
                    titulo="Tópicos monitoreados"
                    valor={datos.topics ? topics.length : null}
                    color="#0d9488"
                />
                <Metrica
                    titulo="Lag total"
                    valor={lagTotal}
                    color={lagTotal === 0 ? '#16a34a' : '#d97706'}
                />
                <Metrica
                    titulo="Nodos RabbitMQ activos"
                    valor={datos.nodes
                        ? nodes.filter(n => n.running).length
                        : null}
                    color="#ea580c"
                />
            </div>

            <Seccion titulo="Kafka · Analítica" color="#0d9488">
                <div className="mon-grid">
                    {metricasKafka.map(([campo, titulo]) => (
                        <Metrica
                            key={campo}
                            titulo={titulo}
                            valor={datos.analytics?.[campo]}
                            anterior={referencia?.analytics?.[campo]}
                            color="#0d9488"
                        />
                    ))}
                </div>

                <p className="mon-muted">
                    Contadores desde el inicio de ms-analytics.
                </p>
            </Seccion>

            <Seccion titulo="Kafka · Brokers" color="#0d9488">
                {brokers.length === 0 && <SinDatos />}

                <div className="mon-grid">
                    {brokers.map(broker => (
                        <div className="mon-broker" key={broker.id}>
                            <strong>Kafka {broker.id}</strong>
                            <span>
                                {broker.host}:{broker.port}
                            </span>
                            <small>
                                {broker.id === datos.cluster?.controllerId
                                    ? 'Controlador'
                                    : 'Broker registrado'}
                            </small>
                        </div>
                    ))}
                </div>
            </Seccion>

            <Seccion titulo="Kafka · Tópicos y replicación" color="#0d9488">
                {topics.length === 0 && <SinDatos />}

                {topics.map(topic => (
                    <article className="mon-topic" key={topic.name}>
                        <h3>{topic.name}</h3>

                        <p>
                            {topic.partitions} particiones
                            {' · '}
                            RF: {topic.replicationFactor}
                            {' · '}
                            Retención: {
                            topic.configs?.['retention.ms']
                                ? Number(topic.configs['retention.ms'])
                                / 86400000
                                : '—'
                        } días
                            {' · '}
                            Cleanup: {
                            topic.configs?.['cleanup.policy'] ?? '—'
                        }
                            {' · '}
                            Min ISR: {
                            topic.configs?.['min.insync.replicas'] ?? '—'
                        }
                        </p>

                        <div className="mon-grid">
                            {lista(topic.partitionDetails).map(p => (
                                <div
                                    className="mon-partition"
                                    key={p.partition}
                                >
                                    <strong>Partición {p.partition}</strong>
                                    <span>Líder: Kafka {p.leader}</span>

                                    <div className="mon-replicas">
                                        {lista(p.replicas).map(id => (
                                            <span
                                                key={id}
                                                className={
                                                    lista(p.inSyncReplicas)
                                                        .includes(id)
                                                        ? 'mon-ok'
                                                        : 'mon-warn'
                                                }
                                            >
                                                K{id}
                                                {id === p.leader ? ' · L' : ''}
                                            </span>
                                        ))}
                                    </div>

                                    <small>
                                        ISR: {lista(p.inSyncReplicas).length}
                                        /{lista(p.replicas).length}
                                    </small>
                                </div>
                            ))}
                        </div>
                    </article>
                ))}
            </Seccion>

            <Seccion titulo="Kafka · Consumer groups" color="#0d9488">
                {groups.length === 0 && <SinDatos />}

                {groups.map(group => (
                    <article className="mon-topic" key={group.groupId}>
                        <h3>{group.groupId}</h3>

                        <p>
                            Estado: {group.state}
                            {' · '}
                            Miembros: {group.members}
                            {' · '}
                            Lag total: {group.totalLag}
                        </p>

                        <div className="mon-table-wrap">
                            <table>
                                <thead>
                                <tr>
                                    <th>Partición</th>
                                    <th>Offset actual</th>
                                    <th>Offset final</th>
                                    <th>Lag</th>
                                </tr>
                                </thead>
                                <tbody>
                                {lista(group.offsets).map(o => (
                                    <tr key={`${o.topic}-${o.partition}`}>
                                        <td>P{o.partition}</td>
                                        <td>{o.currentOffset}</td>
                                        <td>{o.logEndOffset}</td>
                                        <td>
                                                <span className={
                                                          o.lag === 0
                                                              ? 'mon-ok'
                                                              : 'mon-warn'
                                                      }>
                                                    {o.lag}
                                                </span>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    </article>
                ))}
            </Seccion>

            <Seccion titulo="RabbitMQ · Procesamiento" color="#ea580c">
                <div className="mon-grid">
                    {metricasRabbit.map(([campo, titulo]) => (
                        <Metrica
                            key={campo}
                            titulo={titulo}
                            valor={datos.rabbit?.[campo]}
                            anterior={referencia?.rabbit?.[campo]}
                            color="#ea580c"
                        />
                    ))}
                </div>

                <p className="mon-muted">
                    Contadores desde el inicio de ms-eventos-rabbit.
                </p>
            </Seccion>

            <Seccion titulo="RabbitMQ · Nodos" color="#ea580c">
                {nodes.length === 0 && <SinDatos />}

                <div className="mon-grid">
                    {nodes.map(node => (
                        <div className="mon-broker" key={node.name}>
                            <strong>{node.name}</strong>
                            <span className={
                                      node.running ? 'mon-ok' : 'mon-warn'
                                  }>
                                {node.running ? 'Activo' : 'No activo'}
                            </span>
                        </div>
                    ))}
                </div>
            </Seccion>

            <Seccion titulo="RabbitMQ · Colas y DLQ" color="#ea580c">
                {queues.length === 0 ? <SinDatos /> : (
                    <div className="mon-table-wrap">
                        <table>
                            <thead>
                            <tr>
                                <th>Cola</th>
                                <th>Tipo</th>
                                <th>Listos</th>
                                <th>Sin ACK</th>
                                <th>Total</th>
                                <th>Consumidores</th>
                            </tr>
                            </thead>
                            <tbody>
                            {queues.map(q => (
                                <tr key={q.name}>
                                    <td>{q.name}</td>
                                    <td>
                                        {q.name.endsWith('.dlq')
                                            ? 'DLQ'
                                            : 'Principal'}
                                    </td>
                                    <td>{q.messages_ready ?? '—'}</td>
                                    <td>{q.messages_unacknowledged ?? '—'}</td>
                                    <td>
                                            <span className={
                                                      q.name.endsWith('.dlq') &&
                                                      q.messages > 0
                                                          ? 'mon-warn'
                                                          : ''
                                                  }>
                                                {q.messages ?? '—'}
                                            </span>
                                    </td>
                                    <td>{q.consumers ?? '—'}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Seccion>

            <Seccion titulo="Analítica · Productos registrados" color="#0d9488">
                {!datos.productos ? <SinDatos /> :
                    lista(datos.productos).length === 0 ? (
                        <p>Aún no hay productos procesados.</p>
                    ) : (
                        <pre className="mon-json">
                            {JSON.stringify(datos.productos, null, 2)}
                        </pre>
                    )
                }
            </Seccion>

        </div>
    );
}
