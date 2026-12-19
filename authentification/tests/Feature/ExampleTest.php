<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    // Vérifie que le backend ne sert aucune page web à la racine.
    public function test_the_root_route_does_not_serve_a_page(): void
    {
        $this->get('/')->assertNotFound();
    }
}
