import styles from './ConfirmModal.module.css';

const ConfirmModal = ({ titulo, detalle, labelConfirmar = 'Confirmar', labelCancelar = 'Cancelar', variante = 'primario', onConfirm, onCancel }) => (
  <div className={styles.overlay} onClick={onCancel}>
    <div className={styles.sheet} onClick={e => e.stopPropagation()}>
      <p className={styles.titulo}>{titulo}</p>
      {detalle && <p className={styles.detalle}>{detalle}</p>}
      <div className={styles.botones}>
        <button className={styles.btnCancelar} onClick={onCancel}>{labelCancelar}</button>
        <button className={`${styles.btnConfirmar} ${styles[`btn_${variante}`]}`} onClick={onConfirm}>
          {labelConfirmar}
        </button>
      </div>
    </div>
  </div>
);

export default ConfirmModal;
