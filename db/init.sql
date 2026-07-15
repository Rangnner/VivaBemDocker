-- Script de inicialização do banco de dados da Clínica Viva Bem.
-- Executado automaticamente pelo container do MySQL na primeira subida
-- (montado em /docker-entrypoint-initdb.d).

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS professionals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  specialty VARCHAR(100) NOT NULL,
  crm VARCHAR(50) NOT NULL,
  photo VARCHAR(255) NOT NULL,
  bio TEXT,
  INDEX idx_specialty (specialty)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS appointments (
  id CHAR(36) PRIMARY KEY,
  professional_id INT NOT NULL,
  patient_name VARCHAR(150) NOT NULL,
  cpf CHAR(11) NOT NULL,
  appointment_date DATE NOT NULL,
  appointment_time VARCHAR(5) NOT NULL,
  status ENUM('agendado', 'cancelado') NOT NULL DEFAULT 'agendado',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  canceled_at DATETIME NULL,
  CONSTRAINT fk_appointments_professional
    FOREIGN KEY (professional_id) REFERENCES professionals(id)
    ON DELETE CASCADE,
  INDEX idx_cpf (cpf),
  INDEX idx_professional_date_time (professional_id, appointment_date, appointment_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dados iniciais (mesma base usada nos Projetos 02 e 03)
INSERT INTO professionals (name, specialty, crm, photo, bio) VALUES
('Dra. Ana Beatriz Souza', 'Clínica Geral', 'CRM-SP 123456', '/images/professionals/ana-beatriz-souza.jpg', 'Mais de 12 anos de experiência em atendimento clínico geral e prevenção de doenças.'),
('Dr. Carlos Eduardo Lima', 'Cardiologia', 'CRM-SP 234567', '/images/professionals/carlos-eduardo-lima.jpg', 'Especialista em cardiologia clínica, ecocardiograma e prevenção cardiovascular.'),
('Dra. Fernanda Alves Ribeiro', 'Pediatria', 'CRM-SP 345678', '/images/professionals/fernanda-alves-ribeiro.jpg', 'Atendimento humanizado para crianças do nascimento até a adolescência.'),
('Dr. Rafael Nogueira Martins', 'Ginecologia', 'CRM-SP 456789', '/images/professionals/rafael-nogueira-martins.jpg', 'Atuação em saúde da mulher, pré-natal e prevenção ginecológica.'),
('Dra. Juliana Prado Castro', 'Psicologia', 'CRP-SP 065432', '/images/professionals/juliana-prado-castro.jpg', 'Psicóloga clínica com foco em terapia cognitivo-comportamental.'),
('Dr. Marcos Vinícius Tavares', 'Nutrição', 'CRN-3 12345', '/images/professionals/marcos-vinicius-tavares.jpg', 'Nutricionista especializado em reeducação alimentar e nutrição esportiva.'),
('Dra. Patrícia Gomes Andrade', 'Fisioterapia', 'CREFITO-3 98765', '/images/professionals/patricia-gomes-andrade.jpg', 'Especialista em fisioterapia ortopédica e reabilitação motora.'),
('Dr. Henrique Barbosa Costa', 'Clínica Geral', 'CRM-SP 567890', '/images/professionals/henrique-barbosa-costa.jpg', 'Clínico geral com atuação em check-ups e acompanhamento de doenças crônicas.'),
('Dra. Camila Rocha Fernandes', 'Exames Laboratoriais e de Imagem', 'CRM-SP 678901', '/images/professionals/camila-rocha-fernandes.jpg', 'Responsável técnica pelo setor de diagnóstico por imagem e laboratório.'),
('Dr. Thiago Mendes Oliveira', 'Cardiologia', 'CRM-SP 789012', '/images/professionals/thiago-mendes-oliveira.jpg', 'Cardiologista com foco em exames de esforço e holter.');
