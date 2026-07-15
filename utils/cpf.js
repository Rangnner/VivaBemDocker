/**
 * Utilitários para validação e formatação de CPF.
 */

function onlyDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

/**
 * Valida um CPF usando o algoritmo oficial de dígitos verificadores.
 * Aceita CPF com ou sem máscara (000.000.000-00 ou 00000000000).
 */
function isValidCPF(cpf) {
  const digits = onlyDigits(cpf);

  if (digits.length !== 11) return false;

  // Rejeita sequências repetidas (ex: 111.111.111-11), que passariam no
  // cálculo dos dígitos mas não são CPFs válidos.
  if (/^(\d)\1{10}$/.test(digits)) return false;

  const calcCheckDigit = (base) => {
    let sum = 0;
    let weight = base.length + 1;
    for (const digit of base) {
      sum += Number(digit) * weight;
      weight--;
    }
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  const base = digits.slice(0, 9);
  const digit1 = calcCheckDigit(base);
  const digit2 = calcCheckDigit(base + digit1);

  return digits === base + String(digit1) + String(digit2);
}

function formatCPF(cpf) {
  const digits = onlyDigits(cpf);
  if (digits.length !== 11) return cpf;
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

module.exports = { isValidCPF, formatCPF, onlyDigits };
