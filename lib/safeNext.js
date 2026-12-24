// Destino al que volver después de ingresar o verificar el email. Sólo pantallas
// propias de /account, para que un enlace armado no mande a otro sitio.
const NEXT = /^\/account\/[A-Za-z0-9/_-]*(\?((grupo|plan|disciplina)=\d+|area=competencia|para=(me|other)))?$/;

export const safeNext = (value) => (typeof value === 'string' && NEXT.test(value) ? value : '');
