import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from '../LanguageContext.jsx'
import Icon from './Icon.jsx'
import './modal.css'

/** A window in the middle of the screen. Escape, the X and a click outside close it. */
export default function Modal({ title, onClose, className = '', children }) {
  const { t } = useLanguage()
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return createPortal(
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onMouseDown={(event) => { if (event.target === ref.current) onClose() }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="modal-body">
        <header className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="modal-close" aria-label={t('close')} onClick={onClose}><Icon name="close" size={18} /></button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}
