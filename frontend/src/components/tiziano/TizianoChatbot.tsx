import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/tiziano.css';

type TizianoChatbotProps = {
  onClose: () => void;
  onBack?: () => void;
};

type Pantalla =
  | 'menu'
  | 'reservarTurno'
  | 'consultarTurnos'
  | 'reprogramarTurno'
  | 'cancelarTurno'
  | 'servicios'
  | 'peluqueria'
  | 'barberia'
  | 'manicuria'
  | 'estetica'
  | 'pestanas'
  | 'precios';

const menu: { pantalla: Pantalla; texto: string }[] = [
  { pantalla: 'reservarTurno', texto: 'Reservar turno' },
  { pantalla: 'consultarTurnos', texto: 'Consultar turnos' },
  { pantalla: 'reprogramarTurno', texto: 'Reprogramar turno' },
  { pantalla: 'cancelarTurno', texto: 'Cancelar turno' },
  { pantalla: 'servicios', texto: 'Consultar servicios' },
  { pantalla: 'precios', texto: 'Consultar precios' },
];

const areas: { pantalla: Pantalla; titulo: string; servicios: string[] }[] = [
  {
    pantalla: 'peluqueria',
    titulo: 'Peluquería',
    servicios: ['Corte de cabello', 'Tintura y coloración', 'Peinados', 'Alisados', 'Tratamientos capilares'],
  },
  {
    pantalla: 'barberia',
    titulo: 'Barbería',
    servicios: ['Corte de cabello', 'Corte clásico', 'Tratamientos capilares'],
  },
  {
    pantalla: 'manicuria',
    titulo: 'Manicuría',
    servicios: ['Esmaltado tradicional', 'Esmaltado permanente'],
  },
  {
    pantalla: 'estetica',
    titulo: 'Estética',
    servicios: ['Estética corporal', 'Estética facial'],
  },
  {
    pantalla: 'pestanas',
    titulo: 'Pestañas',
    servicios: ['Colocación de pestañas'],
  },
];

const TizianoChatbot: React.FC<TizianoChatbotProps> = ({ onClose, onBack }) => {
  const [pantalla, setPantalla] = useState<Pantalla>('menu');
  const area = areas.find((item) => item.pantalla === pantalla);

  const cerrarChat = () => {
    setPantalla('menu');
    onClose();
  };

  const volverAlMenu = (
    <button type="button" className="tiziano-volver" onClick={() => setPantalla('menu')}>
      Volver al menú
    </button>
  );

  return (
    <div className="tiziano-chatbot">
      <div className="tiziano-chatbot-header">
        <div>
          <div className="tiziano-nombre">Tiziano</div>
          <div className="tiziano-subheader">Peluquería y spa</div>
        </div>

        <div className="tiziano-header-acciones">
          {onBack && (
            <button type="button" className="tiziano-header-volver" onClick={onBack}>
              Gestiva
            </button>
          )}
          <button
            type="button"
            className="tiziano-cerrar"
            onClick={cerrarChat}
            aria-label="Cerrar chat"
          >
            ×
          </button>
        </div>
      </div>

      <div className="tiziano-chatbot-cuerpo">
        {pantalla === 'menu' && (
          <>
            <div className="tiziano-message">Hola, en qué te puedo ayudar?</div>
            {menu.map((item) => (
              <button
                key={item.pantalla}
                type="button"
                className="tiziano-opcion"
                onClick={() => setPantalla(item.pantalla)}
              >
                {item.texto}
              </button>
            ))}
          </>
        )}

        {pantalla === 'servicios' && (
          <>
            <div className="tiziano-message">
              <strong>Servicios</strong>
              Elegí un área.
            </div>
            {areas.map((item) => (
              <button
                key={item.pantalla}
                type="button"
                className="tiziano-opcion"
                onClick={() => setPantalla(item.pantalla)}
              >
                {item.titulo}
              </button>
            ))}
            {volverAlMenu}
          </>
        )}

        {area && (
          <>
            <div className="tiziano-message">
              <strong>{area.titulo}</strong>
            </div>
            <ul className="tiziano-servicios">
              {area.servicios.map((servicio) => (
                <li key={servicio}>{servicio}</li>
              ))}
            </ul>
            <button type="button" className="tiziano-volver" onClick={() => setPantalla('servicios')}>
              Volver a servicios
            </button>
            {volverAlMenu}
          </>
        )}

        {pantalla === 'reservarTurno' && (
          <>
            <div className="tiziano-message">
              <strong>Reservar turno</strong>
              Ingresá a la agenda para registrar una nueva reserva.
            </div>
            <Link to="/agenda" className="tiziano-accion" onClick={onClose}>
              Ir a la agenda
            </Link>
            {volverAlMenu}
          </>
        )}

        {pantalla === 'consultarTurnos' && (
          <>
            <div className="tiziano-message">
              <strong>Consultar turnos</strong>
              Ingresá a la agenda para ver los turnos programados.
            </div>
            <Link to="/agenda" className="tiziano-accion" onClick={onClose}>
              Ir a la agenda
            </Link>
            {volverAlMenu}
          </>
        )}

        {pantalla === 'reprogramarTurno' && (
          <>
            <div className="tiziano-message">
              <strong>Reprogramar turno</strong>
              Ingresá a la agenda para cancelar el turno actual y dar de alta uno nuevo en el horario elegido.
            </div>
            <Link to="/agenda" className="tiziano-accion" onClick={onClose}>
              Ir a la agenda
            </Link>
            {volverAlMenu}
          </>
        )}

        {pantalla === 'cancelarTurno' && (
          <>
            <div className="tiziano-message">
              <strong>Cancelar turno</strong>
              Podés cancelarlo desde la agenda.
            </div>
            <Link to="/agenda" className="tiziano-accion" onClick={onClose}>
              Ir a la agenda
            </Link>
            {volverAlMenu}
          </>
        )}

        {pantalla === 'precios' && (
          <>
            <div className="tiziano-message">
              <strong>Precios</strong>
              Los precios de cada servicio están en la agenda online.
            </div>
            <a href="/s/tiziano" className="tiziano-accion" onClick={onClose}>
              Ver precios
            </a>
            {volverAlMenu}
          </>
        )}
      </div>
    </div>
  );
};

export default TizianoChatbot;
