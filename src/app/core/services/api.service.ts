import { HttpClient, HttpHeaders, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable, tap } from "rxjs";
import { environment } from "src/environments/environment";

export type ApiParams =
  | HttpParams
  | {
      [param: string]:
        | string
        | number
        | boolean
        | ReadonlyArray<string | number | boolean>;
    };
export type ApiHeaders = HttpHeaders | { [header: string]: string | string[] };

@Injectable({
  providedIn: "root",
})
export class ApiService {
  private _http = inject(HttpClient);
  private _url = environment.API;

  /**
   * Realiza una petición GET genérica
   * @param endpoint Endpoint relativo o URL absoluta
   * @param params Parámetros de la consulta
   */
  public get<T>(
    endpoint: string,
    params?: ApiParams,
    headers?: ApiHeaders,
  ): Observable<T> {
    console.log(this._resolveUrl(endpoint));
    return this._http.get<T>(this._resolveUrl(endpoint), { params, headers });
  }

  /**
   * Realiza una petición POST genérica
   * @param endpoint Endpoint relativo
   * @param body Cuerpo de la petición
   */
  public post<T>(
    endpoint: string,
    body: unknown,
    params?: ApiParams,
    headers?: ApiHeaders,
  ): Observable<T> {
    let request = this._http.post<T>(this._resolveUrl(endpoint), body, {
      params,
      headers,
    });

    if (endpoint.startsWith("divisa")) {
      request = request.pipe(
        tap((res: any) => {
          if (res && res.success && res.data) {
            const data = res.data;
            sessionStorage.setItem(
              "tasa_activa_" + data.moneda,
              JSON.stringify(data),
            );
            sessionStorage.setItem("tasa_valor_" + data.moneda, data.valor);
            sessionStorage.setItem("tasa_fecha_" + data.moneda, data.fecha);
            sessionStorage.setItem("tasa_activa", JSON.stringify(data));
          }
        }),
      );
    }

    return request;
  }

  /**
   * Realiza una petición POST genérica que retorna un Blob
   * @param endpoint Endpoint relativo
   * @param body Cuerpo de la petición
   */
  public postBlob(
    endpoint: string,
    body: unknown,
    params?: ApiParams,
    headers?: ApiHeaders,
  ): Observable<Blob> {
    return this._http.post(this._resolveUrl(endpoint), body, {
      params,
      headers,
      responseType: "blob",
    });
  }

  /**
   * Realiza una petición PUT genérica
   * @param endpoint Endpoint relativo
   * @param body Cuerpo de la petición
   */
  public put<T>(
    endpoint: string,
    body: unknown,
    params?: ApiParams,
    headers?: ApiHeaders,
  ): Observable<T> {
    return this._http.put<T>(this._resolveUrl(endpoint), body, {
      params,
      headers,
    });
  }

  /**
   * Realiza una petición DELETE genérica
   * @param endpoint Endpoint relativo
   */
  public delete<T>(
    endpoint: string,
    params?: ApiParams,
    headers?: ApiHeaders,
  ): Observable<T> {
    return this._http.delete<T>(this._resolveUrl(endpoint), {
      params,
      headers,
    });
  }

  /**
   * Descarga un archivo (Blob)
   * @param endpoint Endpoint del archivo
   */
  public getFile(endpoint: string): Observable<Blob> {
    return this._http.get(this._resolveUrl(endpoint), { responseType: "blob" });
  }

  /**
   * Sube un archivo mediante POST
   * @param endpoint Endpoint destino
   * @param body Puede ser FormData u otro objeto
   */
  public upload<T>(endpoint: string, body: unknown): Observable<T> {
    return this._http.post<T>(this._resolveUrl(endpoint), body);
  }

  // --- Métodos Legacy / Específicos del Proyecto ---

  /**
   * Construye la URL completa manejando slashes y dominios
   */
  private _resolveUrl(endpoint: string): string {
    if (/^https?:\/\//.test(endpoint)) return endpoint;

    // Asegurar que la URL base termine en /
    const baseUrl = this._url.endsWith("/") ? this._url : `${this._url}/`;
    // Limpiar el endpoint de slash inicial
    const cleanEndpoint = endpoint.startsWith("/")
      ? endpoint.substring(1)
      : endpoint;

    let url = baseUrl + cleanEndpoint;

    // Regla: si el endpoint inicia con 'crud' o 'fnx' y NO contiene ya el hash, lo anexamos.
    // Se asume que estos endpoints requieren la firma del hash.
    if (
      cleanEndpoint.startsWith("crud") &&
      !cleanEndpoint.includes(environment.Hash)
    ) {
      url += ":" + environment.Hash;
    }

    return url;
  }

  /**
   * @param id uuid del usuario su conexion
   * @returns
   */
  public ExecBackup(dump: unknown): Observable<any> {
    return this.post("db/dump", dump);
  }

  /**
   * @param id uuid del usuario su conexion
   * @returns
   */
  public ExecRestore(restore: unknown): Observable<any> {
    return this.post("db/restore", restore);
  }

  /**
   * @param tipo png | base64
   * @returns QR
   */
  public GenerarQR_TOTP(tipo: string): Observable<any> {
    return this.post(`wusuario/gtotp/${tipo}`, {});
  }

  /**
   * @param tipo png | base64
   * @returns QR
   */
  public Validar_TOTP(codigo: string, tempAuthToken: string): Observable<any> {
    const headers = new HttpHeaders({
      Authorization: `Bearer ${tempAuthToken}`,
      "X-Skip-Interceptor": "true",
    });
    return this.post("wusuario/vtotp", { codigo }, undefined, headers);
  }

  /**
   * @param tipo png | base64
   * @returns QR
   */
  public MultipleSesion(tempAuthToken: string): Observable<any> {
    const headers = new HttpHeaders({
      Authorization: `Bearer ${tempAuthToken}`,
      "X-Skip-Interceptor": "true",
    });
    return this.post("wusuario/multiplesesion", {}, undefined, headers);
  }
  /**
   * @param tipo png | base64
   * @returns QR
   */
  public GetImageQR(id: string): Observable<any> {
    return this.get(`imgslocalbase64/${id}`);
  }

  /**
   * @param tipo png | base64
   * @returns QR
   */
  public MakeQR(objeto: unknown): Observable<any> {
    return this.post("makeqr", objeto);
  }

  /**
   * @param tipo png | base64
   * @returns QR
   */
  public MakeQR_Libre(objeto: { id: string; ruta: string }): Observable<any> {
    return this.get("genqr-libre/" + objeto.id + "/" + objeto.ruta);
  }

  /**
   * Obtiene la fotografía de un afiliado (militar titular o familiar) en formato Blob.
   * @param militarCedula Cédula del militar titular.
   * @param familiarCedula Cédula opcional del familiar. Si se suministra, se busca foto[familiarCedula].jpg
   */
  public getPhotoId(
    militarCedula: string,
    familiarCedula?: string,
  ): Observable<Blob> {
    const filename = familiarCedula ? `foto${familiarCedula}.jpg` : "foto.jpg";
    const payload = {
      ruta: `img/temp/${militarCedula}/`,
      archivo: filename,
    };
    return this.postBlob("dwscdn", payload);
  }

  /**
   * Realiza una petición POST procesando la respuesta como Stream (Chunked).
   * Útil para grandes conjuntos de datos enviados por el backend en fragmentos.
   * @param endpoint Endpoint relativo
   * @param body Cuerpo de datos
   */
  // public async postStream<T>(endpoint: string, body: unknown): Promise<T> {
  //     const url = this._resolveUrl(endpoint);
  //     const token = sessionStorage.getItem('token'); // Ajustar según almacenamiento real

  //     const headers: Record<string, string> = {
  //         'Content-Type': 'application/json'
  //     };
  //     if (token) headers['Authorization'] = `Bearer ${token}`;

  //     try {
  //         const response = await fetch(url, {
  //             method: 'POST',
  //             headers: headers,
  //             body: JSON.stringify(body)
  //         });

  //         if (!response.ok) {
  //             throw new Error(`HTTP Stream Error: ${response.status}`);
  //         }

  //         const reader = response.body?.getReader();
  //         if (!reader) throw new Error('Response body is not readable');

  //         const decoder = new TextDecoder();
  //         let jsonAccumulator = '';

  //         // Lectura del stream
  //         let chunkCount = 0;
  //         while (true) {
  //             const { done, value } = await reader.read();
  //             if (done) break;
  //             chunkCount++;
  //             console.log(`[Stream] Received chunk #${chunkCount}, size: ${value.length} bytes`);
  //             jsonAccumulator += decoder.decode(value, { stream: true });
  //         }
  //         console.log(`[Stream] Finished. Total chunks: ${chunkCount}. Total size: ${jsonAccumulator.length} chars.`);

  //         // Parseo final del JSON completo
  //         return JSON.parse(jsonAccumulator) as T;

  //     } catch (error) {
  //         console.error('Stream processing failed:', error);
  //         throw error;
  //     }
  // }

  public async postStream<T>(
    endpoint: string,
    body: unknown,
    onRow: (row: T) => void,
  ): Promise<void> {
    console.log(`[ApiService] Inciando stream para: ${endpoint}`);
    const url = this._resolveUrl(endpoint);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionStorage.getItem("token")}`,
        },
        body: JSON.stringify(body),
      });

      console.log(
        `[ApiService] Respuesta Recibida: ${response.status} ${response.statusText}`,
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP Error ${response.status}: ${errorText}`);
      }

      if (!response.body) {
        throw new Error(
          "El cuerpo de la respuesta está vacío (no hay stream).",
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let partialChunk = "";
      let rowCount = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          const remaining = (partialChunk + decoder.decode()).trim();
          if (remaining) {
            try {
              const row = JSON.parse(remaining) as T;
              rowCount++;
              onRow(row);
            } catch (e) {
              console.error(
                "[ApiService] Error parseando JSON final del stream:",
                remaining,
                e,
              );
            }
          }
          console.log(
            `[ApiService] Stream finalizado. Total filas: ${rowCount}`,
          );
          break;
        }

        // Concatenamos con lo que quedó del chunk anterior
        const chunk = partialChunk + decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        // El último elemento es lo que queda incompleto para el siguiente ciclo
        partialChunk = lines.pop() || "";

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (trimmedLine) {
            try {
              const row = JSON.parse(trimmedLine) as T;
              rowCount++;
              onRow(row);
            } catch (e) {
              console.error(
                "[ApiService] Error parseando JSON en línea:",
                trimmedLine,
                e,
              );
            }
          }
        }
      }
    } catch (error) {
      console.error("[ApiService] Fallo en postStream:", error);
      throw error;
    }
  }
}
