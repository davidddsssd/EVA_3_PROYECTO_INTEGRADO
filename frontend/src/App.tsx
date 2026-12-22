import { useEffect, useMemo, useState } from 'react';

type Role = 'OPERARIO' | 'ENCARGADA' | 'VENDEDOR' | 'ADMIN_OPERATIVO' | 'ADMIN_TI';
type User = { nombre: string; email: string; rol: Role };
type Order = {
  id_orden: number;
  codigo_ot: string;
  estado: string;
  linea_produccion: string;
  razon_social: string;
  operario_nombre: string;
  material_cliente: boolean;
  fecha_compromiso?: string;
  descripcion?: string;
};
type Section = 'inicio' | 'ordenes' | 'insumos' | 'auditoria';
type Material = Record<string, unknown> & {
  id_insumo: number;
  codigo_sku: string;
  nombre: string;
  stock_actual: number | string;
  stock_minimo: number | string;
  unidad_medida: string;
  categoria: string;
  costo_unitario?: number | string;
};

const roleLabels: Record<Role, string> = {
  OPERARIO: 'Operario de taller',
  ENCARGADA: 'Encargado de producción',
  VENDEDOR: 'Vendedor',
  ADMIN_OPERATIVO: 'Administrador operativo',
  ADMIN_TI: 'Administrador TI'
};

type PersonaIconName = 'operator' | 'production' | 'admin';

const demoUsers: { user: User; subtitle: string; icon: PersonaIconName }[] = [
  {
    user: { nombre: 'Operario de taller', email: 'operario@kotoduo.cl', rol: 'OPERARIO' },
    subtitle: 'Mis trabajos y avance de producción ↗',
    icon: 'operator'
  },
  {
    user: { nombre: 'Encargado de producción', email: 'bianca@kotoduo.cl', rol: 'ENCARGADA' },
    subtitle: 'Órdenes, equipos e inventario ↗',
    icon: 'production'
  },
  {
    user: { nombre: 'Administrador', email: 'rene@kotoduo.cl', rol: 'ADMIN_OPERATIVO' },
    subtitle: 'Control operativo, inventario y auditoría ↗',
    icon: 'admin'
  }
];

const temporaryCredentials = import.meta.env.DEV ? [
  { label: 'Operario', email: import.meta.env.VITE_DEMO_OPERARIO_EMAIL, password: import.meta.env.VITE_DEMO_OPERARIO_PASSWORD },
  { label: 'Encargado de producción', email: import.meta.env.VITE_DEMO_ENCARGADA_EMAIL, password: import.meta.env.VITE_DEMO_ENCARGADA_PASSWORD },
  { label: 'Vendedor', email: import.meta.env.VITE_DEMO_VENDEDOR_EMAIL, password: import.meta.env.VITE_DEMO_VENDEDOR_PASSWORD },
  { label: 'Admin operativo', email: import.meta.env.VITE_DEMO_ADMIN_OPS_EMAIL, password: import.meta.env.VITE_DEMO_ADMIN_OPS_PASSWORD },
  { label: 'Admin TI', email: import.meta.env.VITE_DEMO_ADMIN_TI_EMAIL, password: import.meta.env.VITE_DEMO_ADMIN_TI_PASSWORD }
].filter((account) => account.email && account.password) : [];

function dayOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const demoOrders: Order[] = [
  { id_orden: 452, codigo_ot: 'OT-2026-00452', estado: 'EN_PROCESO', linea_produccion: 'BORDADO', razon_social: 'Café Austral', operario_nombre: 'Operario de taller', material_cliente: false, fecha_compromiso: dayOffset(2), descripcion: 'Delantales corporativos · 24 unidades' },
  { id_orden: 453, codigo_ot: 'OT-2026-00453', estado: 'INGRESADA', linea_produccion: 'CONFECCION', razon_social: 'Sur Outdoor', operario_nombre: 'Operario de taller', material_cliente: false, fecha_compromiso: dayOffset(4), descripcion: 'Polerones bordados · 18 unidades' },
  { id_orden: 454, codigo_ot: 'OT-2026-00454', estado: 'PAUSADA', linea_produccion: 'SUBLIMACION', razon_social: 'Club Deportivo Temuco', operario_nombre: 'Camila Rojas', material_cliente: true, fecha_compromiso: dayOffset(1), descripcion: 'Camisetas de equipo · 32 unidades' },
  { id_orden: 455, codigo_ot: 'OT-2026-00455', estado: 'TERMINADA', linea_produccion: 'GRAN_FORMATO', razon_social: 'Constructora Araucanía', operario_nombre: 'Nicolás Soto', material_cliente: false, fecha_compromiso: dayOffset(0), descripcion: 'Letrero exterior · 1 unidad' },
  { id_orden: 456, codigo_ot: 'OT-2026-00456', estado: 'EN_PROCESO', linea_produccion: 'LETREROS', razon_social: 'Mercado Local', operario_nombre: 'Camila Rojas', material_cliente: false, fecha_compromiso: dayOffset(5), descripcion: 'Letrero de madera · 2 unidades' },
  { id_orden: 457, codigo_ot: 'OT-2026-00457', estado: 'INGRESADA', linea_produccion: 'BORDADO', razon_social: 'Hotel Nevados', operario_nombre: 'Operario de taller', material_cliente: true, fecha_compromiso: dayOffset(7), descripcion: 'Toallas con logotipo · 40 unidades' }
];

const demoMaterials: Material[] = [
  { id_insumo: 1, codigo_sku: 'HIL-POLY-NEG', nombre: 'Hilo poliéster negro · Bobina 5000 m', stock_actual: 15, stock_minimo: 3, unidad_medida: 'bobinas', categoria: 'Hilos industriales', costo_unitario: 4500 },
  { id_insumo: 2, codigo_sku: 'VIN-BLAN-01', nombre: 'Vinilo adhesivo blanco mate', stock_actual: 2, stock_minimo: 5, unidad_medida: 'rollos', categoria: 'Vinilos adhesivos', costo_unitario: 8900 },
  { id_insumo: 3, codigo_sku: 'TEL-ALG-CRU', nombre: 'Tela algodón crudo', stock_actual: 28, stock_minimo: 8, unidad_medida: 'metros', categoria: 'Textiles', costo_unitario: 3200 },
  { id_insumo: 4, codigo_sku: 'TIN-SUB-CMYK', nombre: 'Tinta sublimación set CMYK', stock_actual: 6, stock_minimo: 3, unidad_medida: 'sets', categoria: 'Tintas', costo_unitario: 12500 }
];

const statusColumns = [
  { id: 'INGRESADA', states: ['INGRESADA'], label: 'Por iniciar', color: 'slate' },
  { id: 'EN_PROCESO', states: ['EN_PROCESO'], label: 'En proceso', color: 'blue' },
  { id: 'PAUSADA', states: ['PAUSADA'], label: 'En pausa', color: 'red' },
  { id: 'TERMINADA', states: ['TERMINADA', 'ENTREGADA'], label: 'Terminadas', color: 'green' }
];

async function api<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...init.headers
    }
  });
  const result = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw new Error(result?.error ?? `Error HTTP ${response.status}`);
  return result as T;
}

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
}

function PersonaIcon({ name }: { name: PersonaIconName }) {
  return (
    <svg className="persona-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {name === 'operator' && <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0M8 5.5a4 4 0 0 1 8 0" />
      </>}
      {name === 'production' && <>
        <rect x="4" y="4.5" width="16" height="15" rx="2.5" />
        <path d="M8 9h8M8 13h3M15 13h1M8 16.5h8" />
      </>}
      {name === 'admin' && <>
        <path d="M12 3.5 19 6v5.5c0 4.1-2.8 7.4-7 9-4.2-1.6-7-4.9-7-9V6l7-2.5Z" />
        <path d="m9 12 2 2 4-4" />
      </>}
    </svg>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState('');
  const [demoMode, setDemoMode] = useState(false);
  const [section, setSection] = useState<Section>('inicio');
  const [orders, setOrders] = useState<Order[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [highVisibility, setHighVisibility] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [search, setSearch] = useState('');
  const [email, setEmail] = useState('operario@kotoduo.cl');
  const [password, setPassword] = useState('');

  useEffect(() => {
    fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' })
      .then(async (response) => response.ok ? response.json() : null)
      .then((result) => {
        if (result) {
          setToken(result.accessToken);
          setUser(result.user);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!token || demoMode) return;
    setError('');
    const load = async () => {
      try {
        if (section === 'inicio') {
          const [ordersResult, materialsResult] = await Promise.all([
            api<{ data: Order[] }>('/api/v1/ordenes', token),
            api<{ data: Material[] }>('/api/v1/insumos', token)
          ]);
          setOrders(ordersResult.data);
          setMaterials(materialsResult.data);
        } else if (section === 'ordenes') {
          const [ordersResult, materialsResult] = await Promise.all([
            api<{ data: Order[] }>('/api/v1/ordenes', token),
            api<{ data: Material[] }>('/api/v1/insumos', token)
          ]);
          setOrders(ordersResult.data);
          setMaterials(materialsResult.data);
        } else if (section === 'insumos') {
          const result = await api<{ data: Material[] }>('/api/v1/insumos', token);
          setMaterials(result.data);
        } else if (section === 'auditoria') {
          const result = await api<{ data: Record<string, unknown>[] }>('/api/v1/auditoria/logs', token);
          setLogs(result.data);
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los datos.');
      }
    };
    void load();
  }, [token, section, demoMode]);

  function enterDemo(persona: typeof demoUsers[number]) {
    setUser(persona.user);
    setToken('');
    setDemoMode(true);
    setOrders(persona.user.rol === 'OPERARIO'
      ? demoOrders.filter((order) => order.operario_nombre === persona.user.nombre)
      : demoOrders);
    setMaterials(demoMaterials);
    setSection('inicio');
    setError('');
    setNotice('Sesión de presentación. Los cambios se guardan solo durante esta sesión.');
  }

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'No se pudo iniciar sesión');
      setToken(result.accessToken);
      setUser(result.user);
      setDemoMode(false);
      setSection('inicio');
      setNotice('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    if (!demoMode) {
      try {
        await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
      } catch {
        setError('No se pudo cerrar la sesión en el servidor.');
      }
    }
    setToken('');
    setUser(null);
    setDemoMode(false);
    setSection('inicio');
  }

  async function updateOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOrder || !user) return;
    const form = new FormData(event.currentTarget);
    const estado = String(form.get('estado'));
    const idInsumo = Number(form.get('id_insumo'));
    const cantidad = Number(form.get('cantidad'));
    const consumesMaterial = cantidad > 0 && !selectedOrder.material_cliente;

    try {
      if (demoMode) {
        setOrders((current) => current.map((order) => order.id_orden === selectedOrder.id_orden ? { ...order, estado } : order));
        if (consumesMaterial) {
          setMaterials((current) => current.map((material) => material.id_insumo === idInsumo
            ? { ...material, stock_actual: Math.max(0, Number(material.stock_actual) - cantidad) }
            : material));
        }
      } else {
        await api(`/api/v1/ordenes/${selectedOrder.id_orden}/estado`, token, {
          method: 'PATCH',
          body: JSON.stringify({
            estado,
            ...(consumesMaterial ? { consumo: { id_insumo: idInsumo, cantidad } } : {})
          })
        });
        const result = await api<{ data: Order[] }>('/api/v1/ordenes', token);
        setOrders(result.data);
      }
      setSelectedOrder(null);
      setNotice(selectedOrder.material_cliente && cantidad > 0
        ? 'Orden actualizada. No se descontó stock porque el material es del cliente.'
        : 'Orden actualizada correctamente.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo actualizar la orden.');
    }
  }

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('es');
    if (!query) return orders;
    return orders.filter((order) =>
      [order.codigo_ot, order.linea_produccion, order.razon_social, order.operario_nombre, order.descripcion]
        .some((value) => value?.toLocaleLowerCase('es').includes(query))
    );
  }, [orders, search]);

  if (!user || (!token && !demoMode)) {
    return (
      <main className="login-page">
        <section className="login-layout">
          <div className="login-story">
            <a className="brand login-brand" href="#"><span className="brand-mark">K</span><span>KOTODUO <small>PRODUCCIÓN</small></span></a>
            <div className="story-copy">
              <span className="eyebrow"><span className="live-dot" /> TALLER CONECTADO</span>
              <h1>Del primer hilo<br />a la última entrega.</h1>
              <p>Órdenes, producción e inventario en un solo lugar. Menos mensajes, más claridad para todo el equipo.</p>
            </div>
            <div className="story-bottom"><span>CONFECCIÓN</span><i /><span>BORDADO</span><i /><span>SUBLIMACIÓN</span><i /><span>GRÁFICA</span></div>
          </div>
          <div className="login-content">
            <div className="login-intro">
              <span className="eyebrow">PORTAL DE PRODUCCIÓN</span>
              <h2>Qué bueno tenerte de vuelta</h2>
              <p>Elige tu perfil para continuar o inicia sesión.</p>
            </div>
            <div className="persona-list" aria-label="Perfiles de acceso">
              {demoUsers.map((persona) => (
                <button
                  type="button"
                  className="persona-card group relative flex min-h-[96px] w-full items-center gap-4 overflow-hidden rounded-2xl border border-emerald-100 bg-white px-4 py-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
                  key={persona.user.rol}
                  onClick={() => enterDemo(persona)}
                >
                  <span className={`persona-icon persona-${persona.user.rol.toLowerCase()}`}><PersonaIcon name={persona.icon} /></span>
                  <span className="persona-copy"><strong>{persona.user.nombre}</strong><small>{persona.subtitle}</small></span>
                </button>
              ))}
            </div>
            <details className="login-details">
              <summary>¿Ya tienes una cuenta? Iniciar sesión</summary>
              {temporaryCredentials.length > 0 && (
                <details className="credential-details">
                  <summary>Ver usuarios y contraseñas temporales</summary>
                  <p className="credential-note">Solo para desarrollo local. El inicio de sesión requiere que la API esté activa.</p>
                  <ul className="credential-list">
                    {temporaryCredentials.map((account) => (
                      <li className="credential-item" key={account.label}>
                        <span className="credential-user"><strong>{account.label}</strong><small>{account.email}</small></span>
                        <code>{account.password}</code>
                        <button className="button button-outline" type="button" onClick={() => { setEmail(account.email); setPassword(account.password); }}>Usar</button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <form className="login-form" onSubmit={login}>
                {error && <p className="alert" role="alert">{error}</p>}
                <label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                <label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                <button className="button button-primary full" disabled={busy}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</button>
              </form>
            </details>
            <p className="login-footnote"><span>◈</span> Acceso protegido · Sesión segura para tu equipo</p>
          </div>
        </section>
      </main>
    );
  }

  const canCreate = user.rol === 'ENCARGADA' || user.rol === 'VENDEDOR';
  const canUpdate = user.rol === 'OPERARIO' || user.rol === 'ENCARGADA';
  const canAudit = user.rol === 'ADMIN_TI' || user.rol === 'ADMIN_OPERATIVO';
  const nav: { id: Section; label: string; icon: string; visible: boolean }[] = [
    { id: 'inicio', label: 'Resumen', icon: '◫', visible: true },
    { id: 'ordenes', label: 'Órdenes de trabajo', icon: '▤', visible: true },
    { id: 'insumos', label: 'Insumos', icon: '▧', visible: true },
    { id: 'auditoria', label: 'Auditoría', icon: '⌑', visible: canAudit }
  ];
  const activeOrders = orders.filter((order) => order.estado === 'EN_PROCESO').length;
  const waitingOrders = orders.filter((order) => order.estado === 'INGRESADA').length;
  const lowStock = materials.filter((material) => Number(material.stock_actual) <= Number(material.stock_minimo)).length;
  const sectionTitle = nav.find((item) => item.id === section)?.label ?? 'Resumen';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand sidebar-brand" href="#" onClick={() => setSection('inicio')}><span className="brand-mark">K</span><span>KOTODUO <small>PRODUCCIÓN</small></span></a>
        <div className="workspace-label">ESPACIO DE TRABAJO</div>
        <nav className="side-nav" aria-label="Navegación principal">
          {nav.filter((item) => item.visible).map((item) => (
            <button key={item.id} className={`nav-link ${section === item.id ? 'selected' : ''}`} onClick={() => { setSection(item.id); setSearch(''); }}>
              <span className="nav-icon">{item.icon}</span>{item.label}
              {item.id === 'insumos' && lowStock > 0 && <span className="nav-count">{lowStock}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon">✳</span><strong>¿Necesitas ayuda?</strong><small>Revisa la guía rápida del taller.</small><button onClick={() => setNotice('Guía rápida: revisa tus órdenes, registra el avance y declara el material utilizado.')}>Ver guía <span>→</span></button></div>
          <div className="sidebar-user">
            <span className="avatar">{user.nombre.slice(0, 1).toUpperCase()}</span>
            <span className="sidebar-user-copy"><strong>{user.nombre}</strong><small>{roleLabels[user.rol]}</small></span>
            <button className="logout-icon" onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión">↗</button>
          </div>
        </div>
      </aside>

      <main className={`main-content ${highVisibility ? 'high-visibility' : ''}`}>
        <header className="mobile-header">
          <a className="brand" href="#" onClick={() => setSection('inicio')}><span className="brand-mark">K</span><span>KOTODUO <small>PRODUCCIÓN</small></span></a>
          <button className="logout-icon" onClick={logout} aria-label="Cerrar sesión">↗</button>
        </header>
        <div className="content-inner">
          <div className="topline">
            <div className="breadcrumb">Kotoduo <span>/</span> {sectionTitle}</div>
            <div className="topline-right"><span className="today-label">{new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</span><span className="avatar">{user.nombre.slice(0, 1).toUpperCase()}</span></div>
          </div>
          <section className="welcome-row">
            <div><p className="eyebrow">{section === 'inicio' ? 'PANEL DE PRODUCCIÓN' : roleLabels[user.rol].toUpperCase()}</p><h1>{section === 'inicio' ? `${greeting()}, ${user.nombre.split(' ')[0]}` : sectionTitle}</h1>
              <p className="welcome-subtitle">{section === 'inicio' ? 'Esto es lo que está pasando hoy en el taller.' : section === 'ordenes' ? 'Sigue cada pedido desde el ingreso hasta la entrega.' : section === 'insumos' ? 'Existencias y alertas de materiales de producción.' : 'Registro de actividad del sistema.'}</p>
            </div>
            {section === 'ordenes' && user.rol === 'OPERARIO' && <button className="button button-outline visibility-toggle" onClick={() => setHighVisibility((value) => !value)}><span>◉</span>{highVisibility ? 'Vista normal' : 'Alta visibilidad'}</button>}
          </section>
          {demoMode && <button className="button button-outline" onClick={() => { setDemoMode(false); setUser(null); setSection('inicio'); }}>Salir</button>}
          {error && <p className="alert" role="alert">{error}</p>}
          {notice && <div className="notice" role="status"><span>✓</span>{notice}<button onClick={() => setNotice('')} aria-label="Cerrar aviso">×</button></div>}

          {section === 'inicio' && <Dashboard
            user={user}
            orders={orders}
            activeOrders={activeOrders}
            waitingOrders={waitingOrders}
            lowStock={lowStock}
            onNavigate={setSection}
            onOpenOrder={setSelectedOrder}
            canUpdate={canUpdate}
          />}
          {section === 'ordenes' && <>
            <div className="toolbar">
              <label className="search-box"><span>⌕</span><input aria-label="Buscar órdenes" placeholder="Buscar por OT, cliente o línea…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
              <div className="toolbar-actions">
                {canCreate && <CreateOrder token={token} demoMode={demoMode} onCreated={(order) => setOrders((current) => [order, ...current])} onError={setError} />}
                <span className="order-total">{filteredOrders.length} órdenes</span>
              </div>
            </div>
            {filteredOrders.length === 0 ? <EmptyState title="No encontramos órdenes" body="Prueba con otro código o cliente." /> :
              <div className="kanban-board">{statusColumns.map((column) => {
                const cards = filteredOrders.filter((order) => column.states.includes(order.estado));
                return <section className="kanban-column" key={column.id}>
                  <div className="column-heading"><div><span className={`column-dot dot-${column.color}`} /><h2>{column.label}</h2><span className="column-count">{cards.length}</span></div></div>
                  <div className="column-cards">{cards.map((order) => <OrderCard key={order.id_orden} order={order} canUpdate={canUpdate} onClick={() => canUpdate && setSelectedOrder(order)} />)}
                    {cards.length === 0 && <div className="column-empty">No hay órdenes aquí</div>}
                  </div>
                </section>;
              })}</div>
            }
          </>}
          {section === 'insumos' && <Inventory materials={materials} role={user.rol} demoMode={demoMode} token={token} onMaterialsChange={setMaterials} onError={setError} />}
          {section === 'auditoria' && <AuditLog logs={logs} />}
        </div>
        <footer className="app-footer"><span>© 2026 Kotoduo</span><span>Hecho para que el taller avance <b>✳</b></span></footer>
      </main>
      <nav className="mobile-nav" aria-label="Navegación móvil">
        {nav.filter((item) => item.visible).map((item) => <button key={item.id} className={section === item.id ? 'mobile-nav-item active' : 'mobile-nav-item'} onClick={() => setSection(item.id)}><span>{item.icon}</span>{item.label}</button>)}
      </nav>
      {selectedOrder && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedOrder(null); }}>
        <form className="modal" onSubmit={updateOrder}>
          <div className="modal-heading"><div><span className="eyebrow">ACTUALIZACIÓN DE PRODUCCIÓN</span><h2>{selectedOrder.codigo_ot}</h2></div><button type="button" className="icon-button" aria-label="Cerrar" onClick={() => setSelectedOrder(null)}>×</button></div>
          <p className="modal-description">{selectedOrder.descripcion ?? selectedOrder.razon_social} · {selectedOrder.linea_produccion}</p>
          <label>Estado del trabajo<select name="estado" defaultValue={selectedOrder.estado}><option value="INGRESADA">Por iniciar</option><option value="EN_PROCESO">En proceso</option><option value="PAUSADA">En pausa</option><option value="TERMINADA">Terminada</option><option value="ENTREGADA">Entregada</option></select></label>
          {!selectedOrder.material_cliente && <div className="consumption-panel"><div><strong>Registrar consumo</strong><small>El stock se actualizará al guardar.</small></div><div className="inline-fields"><label>Insumo<select name="id_insumo">{materials.map((material) => <option value={material.id_insumo} key={material.id_insumo}>{material.codigo_sku}</option>)}</select></label><label>Cantidad<input name="cantidad" type="number" min="0" step="0.5" defaultValue="0" /></label></div></div>}
          {selectedOrder.material_cliente && <div className="client-material-note"><span>✳</span><span><strong>Material proporcionado por cliente</strong><small>No se descontará del inventario de Kotoduo.</small></span></div>}
          <div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setSelectedOrder(null)}>Cancelar</button><button className="button button-primary">Guardar avance <span>→</span></button></div>
        </form>
      </div>}
    </div>
  );
}

function Dashboard({ user, orders, activeOrders, waitingOrders, lowStock, onNavigate, onOpenOrder, canUpdate }: {
  user: User;
  orders: Order[];
  activeOrders: number;
  waitingOrders: number;
  lowStock: number;
  onNavigate: (section: Section) => void;
  onOpenOrder: (order: Order) => void;
  canUpdate: boolean;
}) {
  const isOperator = user.rol === 'OPERARIO';
  const finishedOrders = orders.filter((order) => ['TERMINADA', 'ENTREGADA'].includes(order.estado)).length;
  const recentOrders = [...orders].sort((a, b) => String(a.fecha_compromiso ?? '').localeCompare(String(b.fecha_compromiso ?? ''))).slice(0, 4);

  return <>
    <section className="stats-grid">
      <StatCard label={isOperator ? 'Mis trabajos' : 'Órdenes en tablero'} value={String(orders.length)} detail="Seguimiento de producción" icon="▤" tone="blue" />
      <StatCard label="En producción" value={String(activeOrders)} detail="Trabajos en curso" icon="◷" tone="violet" />
      <StatCard label="Por iniciar" value={String(waitingOrders)} detail="Esperando en taller" icon="⌁" tone="amber" />
      <StatCard label="Alertas de stock" value={String(lowStock)} detail={lowStock ? 'Requieren atención' : 'Todo en niveles sanos'} icon="△" tone={lowStock ? 'rose' : 'green'} />
    </section>

    <div className="dashboard-grid">
      <section className="panel production-panel">
        <div className="panel-heading"><div><span className="eyebrow">VISTA RÁPIDA</span><h2>Flujo de producción</h2></div><button className="text-button" onClick={() => onNavigate('ordenes')}>Ver tablero <span>→</span></button></div>
        <div className="production-flow">
          {statusColumns.map((column, index) => {
            const count = orders.filter((order) => column.states.includes(order.estado)).length;
            return <div className="flow-step" key={column.id}><div className={`flow-icon flow-${column.color}`}>{['↗', '◷', 'Ⅱ', '✓'][index]}</div><span>{column.label}</span><strong>{count}</strong></div>;
          })}
        </div>
        <div className="flow-progress"><span style={{ width: `${orders.length ? Math.max(14, (finishedOrders / orders.length) * 100) : 0}%` }} /></div>
        <div className="flow-caption"><span>{finishedOrders} listas o entregadas</span><span>{orders.length} órdenes en total</span></div>
      </section>
      <section className="panel stock-panel">
        <div className="panel-heading"><div><span className="eyebrow">BODEGA</span><h2>Estado de insumos</h2></div><button className="round-arrow" aria-label="Ver insumos" onClick={() => onNavigate('insumos')}>↗</button></div>
        <div className={`stock-highlight ${lowStock ? 'stock-warning' : ''}`}><span className="stock-status-icon">{lowStock ? '!' : '✓'}</span><span><strong>{lowStock ? `${lowStock} ${lowStock === 1 ? 'insumo necesita' : 'insumos necesitan'} atención` : 'Stock saludable'}</strong><small>{lowStock ? 'Hay materiales bajo el mínimo definido.' : 'No hay alertas de quiebre activas.'}</small></span></div>
        <button className="stock-link" onClick={() => onNavigate('insumos')}>Revisar inventario <span>→</span></button>
      </section>
    </div>

    <section className="panel recent-panel">
      <div className="panel-heading"><div><span className="eyebrow">SEGUIMIENTO</span><h2>{isOperator ? 'Mis próximos trabajos' : 'Órdenes próximas a entregar'}</h2></div><button className="text-button" onClick={() => onNavigate('ordenes')}>Ver todas <span>→</span></button></div>
      {recentOrders.length ? <div className="recent-list">{recentOrders.map((order) => <button className="recent-row" key={order.id_orden} onClick={() => canUpdate && onOpenOrder(order)} disabled={!canUpdate}>
        <span className={`line-icon line-${order.linea_produccion.toLowerCase()}`}>{lineAbbr(order.linea_produccion)}</span>
        <span className="recent-info"><strong>{order.codigo_ot}</strong><small>{order.razon_social} <i>·</i> {order.linea_produccion.replace('_', ' ')}</small></span>
        <span className="recent-date">{formatDate(order.fecha_compromiso)}</span>
        <StatusBadge status={order.estado} />
        {canUpdate && <span className="row-chevron">›</span>}
      </button>)}</div> : <EmptyState title="Aún no hay órdenes" body="Cuando se creen órdenes, aparecerán aquí." />}
    </section>
  </>;
}

function StatCard({ label, value, detail, icon, tone }: { label: string; value: string; detail: string; icon: string; tone: string }) {
  return <article className="stat-card"><div className={`stat-icon icon-${tone}`}>{icon}</div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-detail">{detail}</span></article>;
}

function OrderCard({ order, canUpdate, onClick }: { order: Order; canUpdate: boolean; onClick: () => void }) {
  return <article className={`kanban-card ${canUpdate ? 'card-clickable' : ''}`} onClick={onClick} onKeyDown={(event) => { if (canUpdate && (event.key === 'Enter' || event.key === ' ')) onClick(); }} tabIndex={canUpdate ? 0 : -1} role={canUpdate ? 'button' : undefined}>
    <div className="kanban-card-top"><span className={`line-icon line-${order.linea_produccion.toLowerCase()}`}>{lineAbbr(order.linea_produccion)}</span><span className="more-dots" aria-hidden="true">···</span></div>
    <span className="order-code">{order.codigo_ot}</span>
    <h3>{order.descripcion ?? order.razon_social}</h3>
    <p className="client-name">{order.razon_social}</p>
    <div className="card-divider" />
    <div className="card-meta"><span className="assignee-avatar">{order.operario_nombre.slice(0, 1)}</span><span className="assignee-name">{order.operario_nombre}</span><span className="due-date">{formatShortDate(order.fecha_compromiso)}</span></div>
    {order.material_cliente && <span className="material-chip">Material cliente</span>}
  </article>;
}

function CreateOrder({ token, demoMode, onCreated, onError }: { token: string; demoMode: boolean; onCreated: (order: Order) => void; onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, FormDataEntryValue> = Object.fromEntries(form.entries());
    const payload = {
      codigo_ot: String(body.codigo_ot),
      razon_social: String(body.razon_social),
      id_cliente: Number(body.id_cliente),
      id_operario_asignado: Number(body.id_operario_asignado),
      linea_produccion: String(body.linea_produccion),
      fecha_compromiso: String(body.fecha_compromiso),
      descripcion: String(body.descripcion),
      cantidad: Number(body.cantidad),
      precio_unitario: Number(body.precio_unitario),
      material_cliente: body.material_cliente === 'on'
    };
    try {
      if (demoMode) {
        onCreated({
          id_orden: Date.now(),
          codigo_ot: payload.codigo_ot,
          estado: 'INGRESADA',
          linea_produccion: payload.linea_produccion,
          razon_social: payload.razon_social || 'Nuevo cliente',
          operario_nombre: 'Operario de taller',
          material_cliente: body.material_cliente === 'on',
          fecha_compromiso: payload.fecha_compromiso,
          descripcion: payload.descripcion
        });
      } else {
        const result = await api<{ data: { id_orden: number } }>('/api/v1/ordenes', token, {
          method: 'POST',
          body: JSON.stringify({
            codigo_ot: payload.codigo_ot,
            id_cliente: payload.id_cliente,
            id_operario_asignado: payload.id_operario_asignado,
            linea_produccion: payload.linea_produccion,
            fecha_compromiso: payload.fecha_compromiso,
            material_cliente: payload.material_cliente,
            descripcion: payload.descripcion,
            cantidad: payload.cantidad,
            precio_unitario: payload.precio_unitario
          })
        });
        setOpen(false);
        let createdOrder: Order | undefined;
        try {
          const refreshed = await api<{ data: Order[] }>('/api/v1/ordenes', token);
          createdOrder = refreshed.data.find((order) => order.id_orden === result.data.id_orden);
        } catch (cause) {
          const reason = cause instanceof Error ? cause.message : 'Error desconocido';
          onError(`La orden ${String(body.codigo_ot)} se creó, pero no se pudo actualizar el tablero: ${reason}`);
          return;
        }
        if (!createdOrder) {
          onError(`La orden ${String(body.codigo_ot)} se creó, pero no apareció al actualizar el tablero.`);
          return;
        }
        onCreated(createdOrder);
      }
      setOpen(false);
      onError('');
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : 'No se pudo crear la orden.');
    }
  }

  return <div className="create-order-wrap">
    <button className="button button-primary create-order-button" onClick={() => setOpen((value) => !value)}>{open ? '× Cancelar' : <><span>＋</span> Nueva orden</>}</button>
    {open && <form className="create-form" onSubmit={create}>
      <div className="form-heading"><strong>Nueva orden de trabajo</strong><small>Completa los datos para agregarla al tablero.</small></div>
      <label>Código OT<input name="codigo_ot" placeholder="OT-2026-00456" pattern="OT-[0-9]{4}-[0-9]{5}" required /></label>
      <label>Cliente<input name="razon_social" placeholder="Nombre del cliente" required /></label>
      {!demoMode && <label>ID cliente<input name="id_cliente" type="number" min="1" defaultValue="1" required /></label>}
      {!demoMode && <label>ID operario<input name="id_operario_asignado" type="number" min="1" defaultValue="1" required /></label>}
      <label>Línea de producción<select name="linea_produccion"><option>BORDADO</option><option>CONFECCION</option><option>SUBLIMACION</option><option>LETREROS</option><option>GRAN_FORMATO</option></select></label>
      <label>Fecha compromiso<input name="fecha_compromiso" type="date" required /></label>
      <label>Descripción del trabajo<input name="descripcion" placeholder="Producto y cantidad" required /></label>
      {!demoMode && <><label>Cantidad<input name="cantidad" type="number" min="0.01" step="0.01" defaultValue="1" required /></label><label>Precio unitario<input name="precio_unitario" type="number" min="0" step="0.01" defaultValue="0" required /></label></>}
      <label className="check-label"><input name="material_cliente" type="checkbox" /> Material proporcionado por cliente</label>
      <button className="button button-primary" type="submit">Crear orden <span>→</span></button>
    </form>}
  </div>;
}

function Inventory({ materials, role, demoMode, token, onMaterialsChange, onError }: {
  materials: Material[];
  role: Role;
  demoMode: boolean;
  token: string;
  onMaterialsChange: (materials: Material[]) => void;
  onError: (message: string) => void;
}) {
  const [filter, setFilter] = useState('');
  const [adjustment, setAdjustment] = useState<Material | null>(null);
  const [saving, setSaving] = useState(false);
  const showCost = role !== 'OPERARIO' && role !== 'VENDEDOR';
  const canAdjust = role === 'ENCARGADA';
  const visibleMaterials = materials.filter((material) => `${material.nombre} ${material.codigo_sku} ${material.categoria}`.toLowerCase().includes(filter.toLowerCase()));

  async function saveAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adjustment) return;
    const amount = Number(new FormData(event.currentTarget).get('cantidad'));
    setSaving(true);
    try {
      if (demoMode) {
        onMaterialsChange(materials.map((material) => material.id_insumo === adjustment.id_insumo
          ? { ...material, stock_actual: Math.max(0, Number(material.stock_actual) + amount) }
          : material));
      } else {
        await api(`/api/v1/insumos/ajuste`, token, { method: 'POST', body: JSON.stringify({ id_insumo: adjustment.id_insumo, cantidad: amount, motivo: 'Ajuste desde maestro de insumos' }) });
        const result = await api<{ data: Material[] }>('/api/v1/insumos', token);
        onMaterialsChange(result.data);
      }
      setAdjustment(null);
      onError('');
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : 'No se pudo ajustar el inventario.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="inventory-summary">
      <div className="inventory-summary-copy"><span className="eyebrow">CONTROL DE BODEGA</span><h2>Materiales de producción</h2><p>Un vistazo al stock disponible y sus niveles mínimos.</p></div>
      <div className="inventory-kpis"><div><strong>{materials.length}</strong><small>Insumos registrados</small></div><div className={materials.some((item) => Number(item.stock_actual) <= Number(item.stock_minimo)) ? 'kpi-alert' : ''}><strong>{materials.filter((item) => Number(item.stock_actual) <= Number(item.stock_minimo)).length}</strong><small>Alertas activas</small></div></div>
    </div>
    <div className="inventory-toolbar"><label className="search-box"><span>⌕</span><input placeholder="Buscar insumo o SKU…" value={filter} onChange={(event) => setFilter(event.target.value)} /></label><span className="order-total">{visibleMaterials.length} insumos</span></div>
    <div className="inventory-grid">{visibleMaterials.map((material) => {
      const currentStock = Number(material.stock_actual);
      const minimumStock = Number(material.stock_minimo);
      const low = currentStock <= minimumStock;
      const percentage = Math.min(100, minimumStock > 0 ? (currentStock / (minimumStock * 3)) * 100 : 100);
      return <article className={`material-card ${low ? 'material-low' : ''}`} key={material.codigo_sku}>
        <div className="material-card-head"><span className="material-category-icon">{material.categoria.slice(0, 1).toUpperCase()}</span><span className={low ? 'stock-pill stock-pill-low' : 'stock-pill'}><i />{low ? 'Stock bajo' : 'Disponible'}</span></div>
        <span className="material-sku">{material.codigo_sku}</span><h3>{material.nombre}</h3><span className="material-category">{material.categoria}</span>
        <div className="stock-numbers"><span><strong>{currentStock.toLocaleString('es-CL')}</strong> {material.unidad_medida}</span><small>Mínimo {minimumStock.toLocaleString('es-CL')} {material.unidad_medida}</small></div>
        <div className="stock-meter"><span className={low ? 'meter-low' : ''} style={{ width: `${percentage}%` }} /></div>
        <div className="material-card-foot">{showCost && <span>Costo unitario <strong>${Number(material.costo_unitario ?? 0).toLocaleString('es-CL')}</strong></span>}
          {canAdjust && <button className="text-button" onClick={() => setAdjustment(material)}>Ajustar stock <span>→</span></button>}
        </div>
      </article>;
    })}</div>
    {visibleMaterials.length === 0 && <EmptyState title="Sin resultados" body="No hay insumos que coincidan con tu búsqueda." />}
    {adjustment && <div className="modal-backdrop" role="presentation"><form className="modal" onSubmit={saveAdjustment}>
      <div className="modal-heading"><div><span className="eyebrow">MOVIMIENTO DE INVENTARIO</span><h2>Ajustar stock</h2></div><button type="button" className="icon-button" onClick={() => setAdjustment(null)} aria-label="Cerrar">×</button></div>
      <p className="modal-description">{adjustment.codigo_sku} · Disponible: {Number(adjustment.stock_actual).toLocaleString('es-CL')} {adjustment.unidad_medida}</p>
      <label>Cantidad a sumar o restar<input name="cantidad" type="number" step="0.01" required placeholder="Ej. 5 o -2" /></label>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setAdjustment(null)}>Cancelar</button><button className="button button-primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar ajuste'}</button></div>
    </form></div>}
  </>;
}

function AuditLog({ logs }: { logs: Record<string, unknown>[] }) {
  return <section className="panel audit-panel"><div className="panel-heading"><div><span className="eyebrow">TRAZABILIDAD</span><h2>Actividad reciente</h2></div><span className="audit-immutable">◈ Registro inmutable</span></div>
    {logs.length ? logs.map((log, index) => <article className="audit-row" key={String(log._id ?? index)}><span className="audit-event-icon">↻</span><span className="audit-row-main"><strong>{String(log.event_type)}</strong><small>{String((log.actor as Record<string, unknown> | undefined)?.nombre ?? 'Sistema')} · {String((log.entity as Record<string, unknown> | undefined)?.codigo_ot ?? '')}</small><code>{String(log.integrity_hash)}</code></span><time>{formatDate(String(log.timestamp))}</time></article>) : <EmptyState title="Sin actividad registrada" body="Los cambios realizados en órdenes aparecerán en esta bitácora." />}
  </section>;
}

function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = { INGRESADA: 'Por iniciar', EN_PROCESO: 'En proceso', PAUSADA: 'En pausa', TERMINADA: 'Terminada', ENTREGADA: 'Entregada' };
  return <span className={`status-badge badge-${status.toLowerCase()}`}><i />{labels[status] ?? status}</span>;
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return <div className="empty-state"><span>⌕</span><strong>{title}</strong><p>{body}</p></div>;
}

function lineAbbr(line: string): string {
  const abbreviations: Record<string, string> = { BORDADO: 'BO', CONFECCION: 'CO', SUBLIMACION: 'SU', LETREROS: 'LE', GRAN_FORMATO: 'GF' };
  return abbreviations[line] ?? line.slice(0, 2).toUpperCase();
}

function formatShortDate(value?: string): string {
  if (!value) return 'Sin fecha';
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: 'short' }).format(date);
}

function formatDate(value?: string): string {
  if (!value) return 'Por definir';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: 'short' }).format(date);
}
