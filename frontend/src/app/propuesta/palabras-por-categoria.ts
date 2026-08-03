// Diccionarios comerciales adaptados a la cultura de México.
// Port al frontend de plans/raw/03-palabras-por-categoria.ts (fuente original).
// Se usan en la Sección 1 (nube de palabras) y como diccionarios base de la
// Sección 2 (unique-names-generator combina las palabras elegidas + modismos).

export interface CategoriaDiccionario {
  id: string;
  nombre: string;
  descripcion: string;
  palabras: string[];
}

export const CATEGORIAS: CategoriaDiccionario[] = [
  {
    id: 'comida',
    nombre: 'Comida y restaurantes',
    descripcion: 'Taquerías, fondas, antojerías y más.',
    palabras: [
      'taco', 'antojo', 'sabor', 'sazon', 'carbon', 'garnacha', 'chile',
      'fonda', 'comal', 'asador', 'antojito', 'antojeria', 'taqueria', 'receta',
      'casero', 'pica', 'sabroso', 'rico', 'delicia', 'menu', 'platillo',
    ],
  },
  {
    id: 'taller',
    nombre: 'Talleres y automotriz',
    descripcion: 'Mecánicos, refacciones, tuneo y más.',
    palabras: [
      'motor', 'taller', 'tuerca', 'freno', 'mecanico', 'auto', 'carro',
      'servicio', 'refaccion', 'tuneo', 'llanta', 'clutch', 'piston', 'garage',
      'fuga', 'electrico', 'mantenimiento', 'volante', 'velocidad', 'bateria',
    ],
  },
  {
    id: 'menudeo',
    nombre: 'Comercio al por menor',
    descripcion: 'Tienditas, abarrotes, misceláneas, ropa y más.',
    palabras: [
      'tienda', 'mercado', 'abarrotes', 'esquina', 'oferta', 'barato', 'miscelanea',
      'super', 'remate', 'mayoreo', 'surtido', 'local', 'carrito', 'compra',
      'vending', 'chamarra', 'ropa', 'bolsa', 'estilo', 'moda', 'regalo',
    ],
  },
  {
    id: 'servicios',
    nombre: 'Servicios profesionales',
    descripcion: 'Despachos, asesorías, contabilidad, legal y más.',
    palabras: [
      'despacho', 'asesor', 'consultoria', 'legal', 'conta', 'abogado', 'solucion',
      'aliado', 'gestor', 'tramite', 'experto', 'firma', 'estudio', 'estrategia',
      'finanzas', 'pro', 'oficina', 'capital', 'fiscal', 'impulso', 'socio',
    ],
  },
  {
    id: 'farmacia',
    nombre: 'Farmacias y salud',
    descripcion: 'Boticas, clínicas, bienestar y más.',
    palabras: [
      'botica', 'farmacia', 'salud', 'remedio', 'alivio', 'medica', 'clinica',
      'bienestar', 'cuidado', 'drogueria', 'sano', 'doctor', 'receta', 'farma',
      'vitta', 'dosis', 'curativo', 'natural', 'herbolaria', 'formula',
    ],
  },
  {
    id: 'belleza',
    nombre: 'Belleza y cuidado personal',
    descripcion: 'Estéticas, salones, barberías, spas y más.',
    palabras: [
      'estetica', 'salon', 'glam', 'tijera', 'barber', 'peinado', 'corte',
      'piel', 'spa', 'rostro', 'unas', 'maquillaje', 'pestanas', 'guapa',
      'linda', 'rizos', 'espejo', 'look', 'estilo', 'brillo', 'cosmetica',
    ],
  },
  {
    id: 'oficios',
    nombre: 'Construcción y oficios',
    descripcion: 'Plomería, electricistas, albañilería, pintura y más.',
    palabras: [
      'obra', 'plomero', 'tubo', 'cable', 'fuga', 'cemento', 'firme',
      'albanil', 'herreria', 'pintor', 'brocha', 'yeso', 'cruz', 'multiservicios',
      'repara', 'arregla', 'taladro', 'constructor', 'acabados', 'madera',
    ],
  },
  {
    id: 'educacion',
    nombre: 'Educación y cursos',
    descripcion: 'Academias, tutorías, idiomas, diplomados y más.',
    palabras: [
      'academia', 'cursos', 'clase', 'tutor', 'escuela', 'mente', 'saber',
      'aprende', 'instituto', 'aula', 'taller', 'asesoria', 'educa', 'diplomado',
      'estudio', 'guia', 'examen', 'idiomas', 'pizarron', 'beca', 'futuro',
    ],
  },
  {
    id: 'tecnologia',
    nombre: 'Tecnología y sitios web',
    descripcion: 'Apps, sistemas, soporte, software y más.',
    palabras: [
      'digital', 'red', 'sistema', 'click', 'web', 'codigo', 'enlace',
      'app', 'computo', 'soporte', 'tech', 'byte', 'linea', 'nube',
      'virtual', 'smart', 'pixel', 'software', 'diseno', 'innovacion',
    ],
  },
  {
    id: 'mascotas',
    nombre: 'Mascotas y veterinaria',
    descripcion: 'Veterinarias, estética canina, tiendas y más.',
    palabras: [
      'huella', 'perro', 'gato', 'lomito', 'michi', 'vet', 'croqueta',
      'canino', 'peludo', 'paws', 'hueso', 'veterinaria', 'estetica-canina', 'amor-azul',
      'mascota', 'fiel', 'adopta', 'cuidado-animal', 'correa', 'ladrido', 'maullido',
    ],
  },
  {
    id: 'hogar',
    nombre: 'Hogar y decoración',
    descripcion: 'Muebles, decoración, jardín y más.',
    palabras: [
      'casa', 'mueble', 'diseno', 'espacio', 'decoracion', 'confort', 'sala',
      'jardin', 'ambiente', 'estilo', 'cocina', 'cuarto', 'comodo', 'textil',
      'persiana', 'cuadro', 'luz', 'arquitectura', 'renueva', 'hogareno',
    ],
  },
  {
    id: 'logistica',
    nombre: 'Logística y entregas',
    descripcion: 'Mudanzas, mensajería, paquetería, fletes y más.',
    palabras: [
      'flete', 'mudanza', 'envio', 'rapido', 'paquete', 'entrega', 'moto',
      'reparto', 'carga', 'express', 'ruta', 'destino', 'seguro', 'transporte',
      'camion', 'viaje', 'pronto', 'fletero', 'paqueteria', 'vuela',
    ],
  },
  {
    id: 'entretenimiento',
    nombre: 'Entretenimiento y eventos',
    descripcion: 'Fiestas, música, sonido, renta de inflables y más.',
    palabras: [
      'fiesta', 'mariachi', 'sonido', 'evento', 'show', 'diversion',
      'salon-fiestas', 'brincolin', 'inflable', 'pastel', 'magia', 'musica', 'banda',
      'boda', 'dj', 'pista', 'luces', 'festejo', 'animacion', 'kermes',
    ],
  },
  {
    id: 'bienesRaices',
    nombre: 'Bienes raíces',
    descripcion: 'Inmobiliarias, rentas, terrenos y más.',
    palabras: [
      'renta', 'venta', 'propiedad', 'inmueble', 'terreno', 'depa', 'cuarto',
      'local', 'bienes', 'raices', 'inmobiliaria', 'llave', 'techo', 'patrimonio',
      'zona', 'ubicacion', 'plusvalia', 'habita', 'inversion', 'llave-en-mano',
    ],
  },
  {
    id: 'turismo',
    nombre: 'Turismo y viajes',
    descripcion: 'Hoteles, tours, escapadas, ecoturismo y más.',
    palabras: [
      'viaje', 'playa', 'tour', 'mexico', 'ruta', 'escapada', 'hotel',
      'hostal', 'cabana', 'aventura', 'guia', 'destino', 'vuelo', 'maleta',
      'pueblo', 'magico', 'descanso', 'sol', 'paraiso', 'ecoturismo', 'experiencia',
    ],
  },
];

// Prefijos/sufijos y modismos comerciales mexicanos (potenciadores de marca).
export const MODISMOS_MX: string[] = [
  'chido', 'chingon', 'neto', 'bueno', 'padre', 'express', 'centro',
  'norte', 'sur', 'digital', 'ya', 'top', 'club', 'hub', 'mx', 'comercial',
];

// Extensiones soportadas por la verificación (mismo set que el POC).
export const TLDS_VALIDOS: string[] = ['.com', '.mx', '.com.mx', '.studio', '.design', '.online', '.shop'];

export function categoriaPorId(id: string): CategoriaDiccionario | undefined {
  return CATEGORIAS.find((c) => c.id === id);
}
