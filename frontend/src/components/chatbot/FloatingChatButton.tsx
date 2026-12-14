import React, { useState } from 'react';
import { X } from 'lucide-react';
import ChatbotGestiva from './ChatbotGestiva';
import '../../styles/floatingButton.css';
import gestivaLogo from '../../assets/images/gestiva-logo.jpg';

type FloatingChatButtonProps = {
  initialOpen?: boolean;
  onHide?: () => void;
};

const FloatingChatButton: React.FC<FloatingChatButtonProps> = ({ initialOpen = false, onHide }) => {
  const [isOpen, setIsOpen] = useState(initialOpen);

  const handleHide = () => {
    setIsOpen(false);
    onHide?.();
  };

  return (
    <>
      {isOpen && (
        <ChatbotGestiva onClose={() => setIsOpen(false)} />
      )}

      <div className="gestiva-flotante-contenedor">
        <div className="gestiva-flotante-wrapper">
          {onHide ? (
            <button
              type="button"
              className="gestiva-ocultar-boton"
              onClick={handleHide}
              aria-label="Cerrar asistente"
              title="Cerrar asistente"
            >
              <X size={12} strokeWidth={2.4} aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            className="gestiva-flotante-boton"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={isOpen ? 'Cerrar chat' : 'Abrir chat'}
          >
            <img
              src={gestivaLogo}
              alt=""
              className="gestiva-flotante-logotipo"
            />
          </button>
        </div>
      </div>
    </>
  );
};

export default FloatingChatButton;
