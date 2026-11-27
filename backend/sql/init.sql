CREATE TABLE IF NOT EXISTS usuario (
  id_usuario SERIAL PRIMARY KEY,
  rut VARCHAR(12) NOT NULL UNIQUE,
  nombre VARCHAR(150) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  rol VARCHAR(20) NOT NULL CHECK (rol IN ('OPERARIO', 'ENCARGADA', 'VENDEDOR', 'ADMIN_OPERATIVO', 'ADMIN_TI')),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  failed_attempts INT NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMP NULL
);

CREATE TABLE IF NOT EXISTS cliente (
  id_cliente SERIAL PRIMARY KEY,
  rut VARCHAR(12) NOT NULL UNIQUE,
  razon_social VARCHAR(200) NOT NULL,
  telefono VARCHAR(30),
  email VARCHAR(254)
);

CREATE TABLE IF NOT EXISTS categoria_insumo (
  id_categoria SERIAL PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS insumo (
  id_insumo SERIAL PRIMARY KEY,
  id_categoria INT NOT NULL REFERENCES categoria_insumo(id_categoria) ON DELETE RESTRICT,
  codigo_sku VARCHAR(80) NOT NULL UNIQUE,
  nombre VARCHAR(200) NOT NULL,
  stock_actual NUMERIC(10,2) NOT NULL CHECK (stock_actual >= 0),
  stock_minimo NUMERIC(10,2) NOT NULL CHECK (stock_minimo >= 0),
  unidad_medida VARCHAR(40) NOT NULL,
  costo_unitario NUMERIC(10,2) NOT NULL CHECK (costo_unitario >= 0)
);

CREATE TABLE IF NOT EXISTS orden_trabajo (
  id_orden SERIAL PRIMARY KEY,
  codigo_ot VARCHAR(30) NOT NULL UNIQUE,
  id_cliente INT NOT NULL REFERENCES cliente(id_cliente) ON DELETE RESTRICT,
  id_vendedor INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
  id_operario_asignado INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
  linea_produccion VARCHAR(20) NOT NULL CHECK (linea_produccion IN ('CONFECCION', 'BORDADO', 'SUBLIMACION', 'LETREROS', 'GRAN_FORMATO')),
  estado VARCHAR(20) NOT NULL CHECK (estado IN ('INGRESADA', 'EN_PROCESO', 'PAUSADA', 'TERMINADA', 'ENTREGADA')),
  fecha_compromiso DATE NOT NULL,
  material_cliente BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS item_orden (
  id_item SERIAL PRIMARY KEY,
  id_orden INT NOT NULL REFERENCES orden_trabajo(id_orden) ON DELETE CASCADE,
  descripcion VARCHAR(300) NOT NULL,
  cantidad NUMERIC(10,2) NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(10,2) NOT NULL CHECK (precio_unitario >= 0)
);

CREATE TABLE IF NOT EXISTS consumo_insumo (
  id_consumo SERIAL PRIMARY KEY,
  id_orden INT NOT NULL REFERENCES orden_trabajo(id_orden) ON DELETE CASCADE,
  id_insumo INT NOT NULL REFERENCES insumo(id_insumo) ON DELETE RESTRICT,
  cantidad NUMERIC(10,2) NOT NULL CHECK (cantidad > 0),
  id_operario INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
  fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orden_operario_estado ON orden_trabajo(id_operario_asignado, estado);
CREATE INDEX IF NOT EXISTS idx_consumo_orden ON consumo_insumo(id_orden);
