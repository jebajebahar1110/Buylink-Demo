FROM mariadb:11.8.10
COPY --chmod=0644 docker/init-accounts.sh /docker-entrypoint-initdb.d/10-accounts.sh
