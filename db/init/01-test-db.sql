-- Base aparte para los tests. Sin esto, pytest correría contra la base real:
-- los fixtures borran lo que crean, pero un fallo a mitad de camino deja basura
-- en los datos de verdad.
-- Solo se ejecuta la primera vez, cuando el volumen está vacío.
CREATE DATABASE jobanalyzer_test OWNER jobanalyzer;
