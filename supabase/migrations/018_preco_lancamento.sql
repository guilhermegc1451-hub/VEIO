-- 018 · Preços novos (Mensal R$ 59,90 e Vitalício R$ 559) com links novos na Stripe.
-- valor_centavos é o MÍNIMO aceito: até 05/01/2027 o cupom de lançamento cobra R$ 49 e R$ 397.
-- Os links antigos continuam na lista para renovações e pagamentos (boleto) já em andamento.
insert into privado.stripe_produtos (payment_link, plano, valor_centavos, moeda) values
  ('plink_1Upu0GI8U0H9b25BjZctZHW8', 'mensal', 4900, 'brl'),
  ('plink_1Upu0II8U0H9b25BoKqtgUwV', 'vitalicio', 39700, 'brl')
on conflict (payment_link) do update set plano = excluded.plano, valor_centavos = excluded.valor_centavos, moeda = excluded.moeda;
