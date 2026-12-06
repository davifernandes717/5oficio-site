-- Rode DEPOIS de criar o usuário em Authentication > Users (com este mesmo e-mail).
insert into equipe (id, nome, cargo, papel)
select id, 'Administrador', 'Administração', 'admin'
from auth.users
where email = 'davifernandes717@gmail.com'
on conflict (id) do update set papel = 'admin';

-- Conferência: deve aparecer 1 linha com papel = admin
select e.nome, e.papel, u.email from equipe e join auth.users u on u.id = e.id;
