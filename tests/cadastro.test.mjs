import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpfValido, validarCadastro } from '../src/services/cadastroValidation.ts';

const cadastro = { nome: 'Pessoa Teste', telefone: '81999990000', cpf: '111.444.777-35', email: 'pessoa@example.com',
  senha: 'SenhaTeste123', cep: '50000-000', rua: 'Rua de teste', numero: '10', bairro: 'Centro', cidade: 'Recife', estado: 'pe', complemento: '' };

test('cadastro aceita CPF/CEP formatados e UF minúscula', () => {
  assert.equal(validarCadastro(cadastro), null);
});
test('senha curta e senha multibyte longa recebem mensagem específica', () => {
  assert.match(validarCadastro({ ...cadastro, senha: '123456' }), /pelo menos 8/);
  assert.match(validarCadastro({ ...cadastro, senha: 'á'.repeat(37) }), /72 bytes/);
});
test('senha de cadastro exige minúscula, maiúscula e número, como o backend', () => {
  assert.match(validarCadastro({ ...cadastro, senha: 'SENHATESTE123' }), /minúscula/);
  assert.match(validarCadastro({ ...cadastro, senha: 'senhateste123' }), /maiúscula/);
  assert.match(validarCadastro({ ...cadastro, senha: 'SenhaTeste' }), /número/);
});
test('CPF com dígito verificador errado ou repetido é recusado', () => {
  assert.equal(cpfValido('529.982.247-25'), true);
  for (const cpf of ['529.982.247-24', '111.222.333-44', '111.111.111-11']) {
    assert.equal(cpfValido(cpf), false, cpf);
    assert.match(validarCadastro({ ...cadastro, cpf }), /CPF inválido/);
  }
});
test('CPF, CEP e UF inválidos são identificados antes do envio', () => {
  assert.match(validarCadastro({ ...cadastro, cpf: '123' }), /CPF/);
  assert.match(validarCadastro({ ...cadastro, cep: '123' }), /CEP/);
  assert.match(validarCadastro({ ...cadastro, estado: 'XX' }), /UF válida/);
});
test('campos de endereço e nome com poucos caracteres são identificados', () => {
  assert.match(validarCadastro({ ...cadastro, nome: 'A' }), /Nome completo/);
  assert.match(validarCadastro({ ...cadastro, rua: 'A' }), /Rua/);
});
